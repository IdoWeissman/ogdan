#!/usr/bin/env node
// The Overview's drawn destination: Lisbon in the demo rain with the weather line, then other
// skies (the clock and the TripWeather answer are set in the browser), a late forecast, in Hebrew, and with motion off.
// Usage: node .claude/skills/verify-ogdan/journeys/overview-scene.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'overview-scene', viewport });
const { page } = s;
let verdict = 'fail';
const check = (ok, what) => {
  if (!ok) throw new Error(what);
};
try {
  const { trips } = await s.gql('{ trips { id } }');
  const url = `${s.base}/trips/${trips[0].id}/overview`;
  const scene = page.getByTestId('trip-scene');

  await page.goto(url);
  await page.getByText(/14° · Rain/).waitFor();
  await page.getByText('Your balance').waitFor();
  check((await scene.getAttribute('data-scene')) === 'lisbon', 'the scene is not Lisbon');
  check((await page.locator('.animate-rain, [class*=animate-rain]').count()) === 1, 'no rain');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  check(overflow <= 0, `the page scrolls sideways by ${overflow}px`);
  await s.shot('01-rain');
  await page.waitForTimeout(5500);
  const still = await page.evaluate(
    () => document.getAnimations().filter((a) => a.effect.target?.closest('.scene')).length,
  );
  const gap = await page.evaluate(
    () =>
      document.querySelector('.scene').getBoundingClientRect().bottom -
      document.querySelector('.scene-text > :last-child').getBoundingClientRect().bottom,
  );
  check(gap >= 118, `the text ends ${gap}px above the scene's bottom, on the drawing`);
  check(still === 0, 'the scene still moves after five seconds');

  // Other skies: the browser's clock moves, and the forecast's answer is swapped on its way in.
  let answer = null;
  let late = 0;
  await page.route('**/graphql', async (route) => {
    if (!route.request().postData()?.includes('TripWeather')) return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    Object.assign(body.data.trip.weather, answer);
    await new Promise((done) => setTimeout(done, late));
    return route.fulfill({ response, json: body });
  });
  const today = new Date().toISOString().slice(0, 10);
  const skies = [
    ['02-sunny', '12:00', { condition: 'CLEAR', temperature: 18, until: null }, /18° · Sunny/],
    ['03-sunset', '17:30', { condition: 'CLEAR', temperature: 17, until: null }, /17° · Sunny/],
    ['04-clear-night', '22:00', { condition: 'CLEAR', temperature: 11, until: null }, /11° · Clear/],
    ['05-snow', '10:00', { condition: 'SNOW', temperature: -1, until: null }, /−1°.? · Snow/],
    ['05-storm', '10:00', { condition: 'STORM', temperature: 16, until: null }, /16° · Storms/],
    ['05-fog', '10:00', { condition: 'FOG', temperature: 8, until: null }, /8° · Foggy/],
  ];
  for (const [name, time, weather, text] of skies) {
    answer = weather;
    await page.clock.setFixedTime(new Date(`${today}T${time}:00Z`));
    await page.goto(url);
    await page.getByText(text).waitFor();
    await page.getByText('Your balance').waitFor();
    await s.shot(name);
  }

  // A late forecast on a narrow phone, with a line that takes two rows: nothing below it moves
  answer = { condition: 'RAIN', temperature: -10, until: '15:00', next: 'STORM' };
  late = 3000;
  const size = page.viewportSize();
  await page.setViewportSize({ width: 340, height: 844 });
  await page.goto(url);
  await scene.waitFor({ state: 'attached' });
  const header = () => page.locator('.scene-hero').evaluate((el) => el.offsetHeight);
  const before = await header();
  check((await page.locator('.scene-text svg').count()) === 0, 'the forecast was not late');
  await s.shot('05-waiting-for-the-forecast');
  await page.locator('.scene-text svg').waitFor();
  const moved = (await header()) - before;
  check(moved === 0, `the page moves by ${moved}px when the forecast comes`);
  late = 0;
  await page.setViewportSize(size);

  answer = { condition: 'CLEAR', temperature: 18, until: '15:00', next: 'RAIN' };
  await page.clock.setFixedTime(new Date(`${today}T12:00:00Z`));
  await page.goto(`${url}?lang=he`);
  await page.getByText(/שמשי, גשם מ-15:00/).waitFor();
  await page.getByText('היתרה שלך').first().waitFor();
  // the name, then the date: in Hebrew they used to swap ("29 · Ido")
  const [name, date] = await page.evaluate(() => {
    const node = document.querySelector('.scene-text p bdi').firstChild;
    return ['Ido', String(new Date().getUTCDate())]
      .map((word) => node.data.indexOf(word))
      .filter((at) => at >= 0)
      .map((at) => {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + 1);
        return range.getBoundingClientRect().left;
      });
  });
  check(name > date, 'in Hebrew the date reads before the name');
  await s.shot('06-hebrew');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const moving = await scene.evaluate(
    (el) => [...el.querySelectorAll('*')].filter((c) => getComputedStyle(c).animationName !== 'none').length,
  );
  check(moving === 0, 'the scene still moves with reduced motion');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} overview-scene (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
