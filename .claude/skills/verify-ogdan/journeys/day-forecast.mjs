#!/usr/bin/env node
// The forecast on each itinerary day: the trip strip's icons and highs, the line under a day's date,
// a forecast that ends before the trip does, one that can't be had, and Hebrew. Saves nothing.
// Needs WEATHER_DRIVER=demo (up.sh sets it). Usage: node …/day-forecast.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const s = await openSession({ run: 'day-forecast', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
let verdict = 'fail';

try {
  const { trips } = await s.gql('{ trips { id } }');
  const trip = trips[0].id;
  const { trip: stored } = await s.gql(
    '{ trip(id: "' + trip + '") { forecast { date low high condition from until } } }',
  );
  s.note('forecast', stored.forecast);
  /** What the page is told in place of the API's answer; null fails the request. */
  let answer = (forecast) => forecast;
  await page.route('**/graphql', async (route) => {
    if (!route.request().postData()?.includes('query TripForecast')) return route.continue();
    const res = await route.fetch();
    const body = await res.json();
    body.data.trip.forecast = answer(body.data.trip.forecast);
    return route.fulfill({ response: res, json: body });
  });
  const open = async (query = '') => {
    await page.goto(`${s.base}/trips/${trip}/itinerary${query}`);
    await page.locator('[data-ribbon]').first().waitFor();
  };
  const cell = (name) => page.locator('[data-ribbon]').and(page.getByLabel(name));
  const line = (text) => page.getByText(text).filter({ visible: true }).first();

  await open();
  await cell(/^Day 3, .*today.*Rain, high 16°/).waitFor();
  await cell(/^Day 4, .*Cloudy, high 17°/).waitFor();
  await cell(/^Day 5, .*Storms, high 14°/).waitFor();
  if (/high/.test(await cell(/^Day 1, /).getAttribute('aria-label')))
    throw new Error('a day gone by has a forecast');
  await line(/^Rain( until \d\d:00)?$/).waitFor();
  await s.shot('01-today');

  await cell(/^Day 5, /).click();
  await line(/^Storms .?09:00–14:00/).waitFor();
  await page.waitForTimeout(500);
  await s.shot('02-storm-day');

  answer = (forecast) => forecast.slice(0, 2);
  await open();
  await line(/^The forecast reaches .*\. Later days fill in as they get closer\.$/).waitFor();
  await s.shot('03-reaches-part-of-the-trip');

  answer = () => [];
  await open();
  await page.waitForTimeout(1500);
  if (await page.getByText('°').filter({ visible: true }).count())
    throw new Error('weather without a forecast');
  await s.shot('04-no-forecast');

  answer = (forecast) => [{ ...forecast[0], low: -3, high: 2, condition: 'SNOW' }, ...forecast.slice(1, 3)];
  await open('?lang=he');
  await line(/^שלג/).waitFor();
  await line(/^התחזית מגיעה עד/).waitFor();
  await s.shot('05-hebrew-below-zero');
  verdict = 'pass';
} catch (err) {
  s.note('error', String(err));
  await s.shot('99-failed').catch(() => undefined);
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict === 'pass' && !problems.length ? 'PASS' : 'FAIL'} ${viewport}: ${dir}`);
  if (verdict !== 'pass' || problems.length) process.exitCode = 1;
}
