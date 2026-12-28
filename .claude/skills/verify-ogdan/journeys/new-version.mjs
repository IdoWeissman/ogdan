#!/usr/bin/env node
// A newer version of the site is released while a tab is open: the tab says so when you come back
// to it, never refreshes by itself, waits while a form is open, stays closed once closed, and
// refreshes when asked. A page that breaks offers the same refresh. English and Hebrew.
// Usage: node .claude/skills/verify-ogdan/journeys/new-version.mjs [mobile|desktop]
import { releaseNewVersion } from '../../../../scripts/qa-lib.mjs';
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'new-version', viewport });
const { page } = s;
const message = page.getByText('A new version of Ogdan is available');
const expected = (ok, what) => {
  if (!ok) throw new Error(what);
};
let broke = false;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id } }');
  const trip = `${s.base}/trips/${trips[0].id}`;
  await page.clock.install();

  await page.goto(`${trip}/overview`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  await page.evaluate(() => (window.sameTab = true));
  await releaseNewVersion(page);
  await message.waitFor();
  await page.waitForLoadState('networkidle');
  await s.shot('01-message');
  const small = await page
    .getByRole('button', { name: /^(Refresh|Close)$/ })
    .evaluateAll((all) =>
      all.map((b) => b.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44),
    );
  expected(small.length === 0, 'a button is under 44px');
  expected(await page.evaluate(() => window.sameTab), 'the page refreshed by itself');

  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await releaseNewVersion(page);
  expected((await message.count()) === 0, 'came back after it was closed');

  // The last button of a page scrolls clear of it, and closing it by keyboard keeps your place.
  await page.goto(`${trip}/members`);
  const last = page.getByRole('button', { name: 'Delete trip' });
  await last.waitFor();
  await releaseNewVersion(page);
  await message.waitFor();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(200);
  const [end, plate] = [
    await last.boundingBox(),
    await page.getByRole('button', { name: 'Refresh' }).boundingBox(),
  ];
  expected(end.y + end.height <= plate.y, 'covers the last button of the page');
  await s.shot('02-end-of-page');
  await last.focus();
  await page.getByRole('button', { name: 'Refresh' }).focus();
  await page.keyboard.press('Escape');
  expected(
    await last.evaluate((el) => el === document.activeElement),
    'Escape lost the focus',
  );

  // Typing in a form on the page sends it away until that's saved or cleared.
  await page.goto(`${trip}/proposals`);
  // Phones open the form with a button; on a desktop it's always there.
  if (viewport === 'mobile') {
    const open = page.getByRole('button', { name: /propose/i }).filter({ visible: true });
    await open.first().click();
  }
  await releaseNewVersion(page);
  await message.waitFor();
  const what = page.locator('main form input').first();
  await what.fill('Tram 28');
  await message.waitFor({ state: 'detached' });
  await what.fill('');
  await message.waitFor();

  await page.goto(`${trip}/overview`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  await releaseNewVersion(page);
  await page.evaluate(() => (window.sameTab = true));
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.waitForFunction(() => !window.sameTab);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  expected((await message.count()) === 0, 'still there after the refresh');

  await page.goto(`${trip}/expenses?add`);
  await page.getByRole('dialog').waitFor();
  await page.getByLabel(/^Amount/).fill('12.50');
  await releaseNewVersion(page);
  await s.shot('03-form-open');
  expected((await message.count()) === 0, 'covers an open form');
  expected((await page.getByLabel(/^Amount/).inputValue()) === '12.50', 'the form lost its text');

  await page.goto(`${trip}/overview`);
  await page.getByRole('button', { name: 'Ask' }).filter({ visible: true }).click();
  const assistant = page.getByRole('dialog', { name: 'Trip assistant' });
  await assistant.waitFor();
  await releaseNewVersion(page);
  if (viewport === 'mobile')
    expected((await message.count()) === 0, 'covers the assistant');
  else {
    // Room for both: the message sits clear of the side panel.
    const [m, a] = [await message.boundingBox(), await assistant.boundingBox()];
    const close = await page.getByRole('button', { name: 'Close', exact: true }).boundingBox();
    expected(m.x < a.x && close.x + close.width <= a.x, 'covers the assistant');
    await s.shot('04-beside-the-assistant');
  }
  await assistant.getByRole('button', { name: /close/i }).click();
  await message.waitFor();

  await page.goto(`${trip}/overview?lang=he`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  await releaseNewVersion(page);
  await page.getByText('יש גרסה חדשה של אוגדן').waitFor();
  await s.shot('05-message-hebrew');

  // What an old tab can meet on a newer server: an answer its screen doesn't expect.
  broke = true;
  await page.route('**/graphql', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    if (body.data?.trip?.expenses) body.data.trip.expenses = null;
    await route.fulfill({ response, json: body });
  });
  await page.goto(`${trip}/expenses`);
  await page.getByRole('heading', { name: "This page didn't load" }).waitFor();
  await s.shot('06-broken-page');
  await page.goto(`${trip}/expenses?lang=he`);
  await page.getByRole('heading', { name: 'הדף לא נטען' }).waitFor();
  await s.shot('07-broken-page-hebrew');
  await page.unroute('**/graphql');
  await page.getByRole('button', { name: 'רענון' }).click();
  await page.getByRole('heading', { name: 'הוצאות', level: 1 }).waitFor();
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.log(String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  // The broken page logs its own error on purpose.
  const unexpected = broke ? problems.filter((p) => !/null|error boundary|React Router/i.test(p)) : problems;
  console.log(`${verdict.toUpperCase()} new-version (${viewport}). Evidence: ${dir}`);
  if (unexpected.length) console.log(unexpected.join('\n'));
  process.exitCode = verdict === 'pass' && !unexpected.length ? 0 : 1;
}
