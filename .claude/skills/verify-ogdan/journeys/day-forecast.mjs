#!/usr/bin/env node
// The forecast on each itinerary day: the trip ribbon's icons and highs, the line under a day's date,
// the day plan, a day without one (nothing moves when the answer comes), and Hebrew. Saves nothing.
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
  /** What the page is told in place of the API's answer. */
  let answer = (forecast) => forecast;
  let hold = 0;
  await page.route('**/graphql', async (route) => {
    if (!route.request().postData()?.includes('query TripForecast')) return route.continue();
    const res = await route.fetch();
    await new Promise((done) => setTimeout(done, hold));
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
  await cell(/^Day 3, .*today.*Rain.*, high 16°/).waitFor();
  await cell(/^Day 4, .*Cloudy, high 17°/).waitFor();
  await cell(/^Day 5, .*Storms .*09:00–14:00.*, high 14°/).waitFor();
  if (/high/.test(await cell(/^Day 1, /).getAttribute('aria-label')))
    throw new Error('a day gone by has a forecast');
  await line(/^Rain( until \d\d:00)?$/).waitFor();
  await s.shot('01-today');

  await cell(/^Day 5, /).click();
  await line(/^Storms .?09:00–14:00/).waitFor();
  await page.waitForTimeout(500);
  await s.shot('02-storm-day');

  // the day plan says it too: a dialog over the day, a tap from today's heading on phones
  if (viewport === 'mobile') {
    await cell(/^Day 3, /).click();
    await page.getByRole('button', { name: /^Day plan\s*(:|$)/ }).filter({ visible: true }).first().click();
    await page.getByRole('dialog').getByText(/^Rain( until \d\d:00)?$/).waitFor();
    await page.keyboard.press('Escape');
    await cell(/^Day 5, /).click();
  }
  // the storm falls on the day's walk: said on its row and on its card
  await line('Storms in Lisbon during Walk to Boca do Inferno').waitFor();
  await line('Storms expected at this time').waitFor();
  await page.getByRole('button', { name: /1 activity · from 10:00/ }).filter({ visible: true }).first().click();
  await page.getByRole('dialog').getByText('Lisbon', { exact: true }).waitFor();
  await page.getByRole('dialog').getByText(/^Storms .?09:00–14:00/).waitFor();
  // and what to do about it
  await page.getByRole('dialog', { name: /^Day plan/ }).getByRole('button', { name: /^Backup: Surfboard hire/ }).waitFor();
  await page.getByRole('dialog', { name: /^Day plan/ }).getByRole('button', { name: /^Move to another day/ }).waitFor();
  await s.shot('03-day-plan');
  // its backup is in the same storm, and the days to move to open at once, with their weather
  await page.getByRole('dialog', { name: /^Day plan/ }).getByRole('button', { name: /^Backup: Surfboard hire/ }).click();
  await line('Storms expected at this time, so check that the backup is indoors').waitFor();
  await page.waitForTimeout(400);
  await s.shot('03a-backup');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: /^Day plan/ }).getByRole('button', { name: /^Move to another day/ }).click();
  await page.getByRole('option', { name: /^Day 6/ }).getByText('Sunny · 19°').waitFor();
  if (await page.getByRole('option', { name: /^Day 1/ }).count())
    throw new Error('a day gone by is offered to move to');
  await page.waitForTimeout(400);
  await s.shot('03c-move');
  await page.keyboard.press('Escape');
  await page.getByRole('option').first().waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  // focus is back on the link
  await page.waitForFunction(() => /^Move to another day/.test(document.activeElement.textContent));

  // the plan's own sheet has the same ways out: the list opens there, its backups come into view
  await page.keyboard.press('Escape');
  const { trip: planned } = await s.gql(
    '{ trip(id: "' + trip + '") { days { activities { id replacedBooking { id } } } } }',
  );
  const walk = planned.days.flatMap((d) => d.activities).find((a) => a.replacedBooking).id;
  await open('?activity=' + walk);
  await page.getByRole('dialog').getByText('Storms expected at this time', { exact: true }).waitFor();
  await s.shot('03d-ways-out');
  await page.getByRole('dialog').getByRole('button', { name: /^Move to another day/ }).first().click();
  await page.getByRole('option', { name: /^Day 6/ }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('option').first().waitFor({ state: 'detached' });
  await page.getByRole('dialog').getByRole('button', { name: /^Backup: Surfboard hire/ }).click();
  await page.waitForFunction(() => /^Surfboard hire/.test(document.activeElement.textContent));

  // the days don't move under a finger while the list is open and the forecast is late
  hold = 2500;
  await open('?activity=' + walk + '&at=move');
  const sunday = page.getByRole('option', { name: /^Day 6/ });
  await sunday.getByText('Checking the forecast…').waitFor();
  await page.waitForTimeout(1000);
  const early = (await sunday.boundingBox()).y;
  await sunday.getByText('Sunny · 19°').waitFor();
  const late = (await sunday.boundingBox()).y;
  s.note('a day in the open list before and after the answer', { early, late });
  if (Math.abs(early - late) > 1) throw new Error(`the days moved from ${early} to ${late}`);
  hold = 0;

  // rain all day: no plan is singled out, and the row has no check mark
  answer = (forecast) =>
    forecast.map((f, i) =>
      i === 2 ? { ...f, condition: 'RAIN', from: null, until: null, atTimes: false } : f,
    );
  await open('?day=' + stored.forecast[2].date.slice(0, 10));
  await page.getByRole('button', { name: /: Rain\. 1 activity/ }).filter({ visible: true }).first().waitFor();
  await s.shot('03e-rain-all-day');

  // a storm on the day with a clash: the suggested order says which new times are in it
  answer = (forecast) =>
    forecast.map((f, i) =>
      i === 1 ? { ...f, condition: 'STORM', from: '09:00', until: '13:00', atTimes: false } : f,
    );
  await open('?plan=' + stored.forecast[1].date.slice(0, 10) + '&arrange=1');
  const suggested = page.getByRole('region', { name: 'Suggested order' });
  await suggested.getByText('Storms expected at this time').first().waitFor();
  await s.shot('03b-suggested-order');
  // a plan in it without a backup: the AI's ideas for one are a press away, over the day plan
  await open('?plan=' + stored.forecast[1].date.slice(0, 10));
  const ideas = page.getByRole('button', { name: /^Suggest an activity\s*: Lookout/ }).filter({ visible: true }).first();
  await ideas.waitFor();
  await ideas.scrollIntoViewIfNeeded();
  await s.shot('03f-suggest-in-a-storm');
  await ideas.click();
  await page.getByText('09:30, instead of Lookout by the castle').waitFor();
  await page.keyboard.press('Escape');
  await ideas.waitFor();

  // none for a day it should reach: the day says so, and nothing moves when the answer comes
  answer = (forecast) => forecast.slice(0, 1);
  hold = 2500;
  await open(viewport === 'mobile' ? '?day=' + stored.forecast[1].date.slice(0, 10) : '');
  const card = page.getByText('Lookout by the castle').filter({ visible: true }).first();
  await card.waitFor();
  /** Without the ribbon's scrollbar, which this browser may draw late and phones lay over it. */
  const top = async () =>
    (await card.boundingBox()).y -
    (await page.evaluate(() => {
      const track = document.querySelector('[data-ribbon]').closest('[role]:not(button)');
      return track.offsetHeight - track.clientHeight;
    }));
  await page.waitForTimeout(1000);
  const waiting = await top();
  await line(viewport === 'mobile' ? 'No forecast available' : 'No forecast').waitFor();
  const settled = await top();
  s.note('a card before and after the answer', { waiting, settled });
  if (waiting !== settled) throw new Error(`the plans moved from ${waiting} to ${settled}`);
  await s.shot('04-no-forecast');
  hold = 0;

  answer = (forecast) => [{ ...forecast[0], low: -3, high: 2, condition: 'SNOW' }, ...forecast.slice(1, 3)];
  await open('?lang=he');
  await line(/^שלג/).waitFor();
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
