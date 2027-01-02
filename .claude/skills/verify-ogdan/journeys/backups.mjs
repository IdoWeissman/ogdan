#!/usr/bin/env node
// Backup plans end to end: add a backup to a plan, pick another from the group's ideas, go through
// them on the card (swipe line on phones, arrows on desktop), do one instead, undo, and look at it
// in Hebrew. Leaves the demo trip as it was.
// Usage: node .claude/skills/verify-ogdan/journeys/backups.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const phone = viewport === 'mobile';
const s = await openSession({ run: 'backups', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
// each its own hour, so the two can run at the same time
const AT = viewport === 'mobile' ? '15:00' : '18:00';
const PLAN = `QA beach (${viewport})`;
const BACKUP = `QA cinema (${viewport})`;
const IDEA = `QA idea (${viewport})`;
let verdict = 'fail';
let trip;
const made = [];

const propose = async (input) => {
  const { proposeActivity: a } = await s.gql(
    `mutation($input: ProposeActivityInput!) { proposeActivity(input: $input) { id } }`,
    { input: { tripId: trip, ...input } },
  );
  made.push(a.id);
  return a.id;
};
const day5 = async () => {
  const { trip: t } = await s.gql(
    `query($id: ID!) { trip(id: $id) { days { id date position activities {
       id title startTime backups { id title } } } } }`,
    { id: trip },
  );
  return t.days.find((d) => d.position === 4);
};
/** The plan the day has and its backups, whichever of ours that is. */
const expectPlan = async (label, title, backups) => {
  const got = (await day5()).activities.find((a) => a.title.includes(`(${viewport})`));
  s.note(label, got);
  if (got?.title !== title || got.startTime !== AT)
    throw new Error(`${label}: the plan is ${got?.title} at ${got?.startTime}`);
  const have = got.backups.map((b) => b.title).join();
  if (have !== backups.join()) throw new Error(`${label}: backups are ${have}`);
  return got;
};
const dialog = page.locator('dialog').last();
const card = (title) =>
  page.getByRole('button', { name: title, exact: true }).filter({ visible: true });
const forward = () =>
  (phone
    ? page.getByRole('button', { name: new RegExp(`^(2 backups|Next backup).*${viewport}`) })
    : page.getByRole('button', { name: `Next option for ${PLAN}` })
  )
    .filter({ visible: true })
    .click();

try {
  const { trips } = await s.gql('{ trips { id } }');
  trip = trips[0].id;
  const day = await day5();
  const planId = await propose({
    title: PLAN,
    dayId: day.id,
    startTime: AT,
    scheduleNow: true,
  });
  await propose({ title: IDEA, location: 'Belém' });

  await page.goto(`${s.base}/trips/${trip}/itinerary?activity=${planId}`);
  await dialog.getByRole('heading', { name: 'Backups' }).scrollIntoViewIfNeeded();
  await s.shot('01-no-backups-yet');
  await dialog.getByRole('button', { name: 'Add a backup' }).click();
  await dialog.getByText(new RegExp('^Same time as QA beach')).waitFor();
  await dialog.getByLabel('What').first().fill(BACKUP);
  await dialog.getByLabel(/^Cost pp/).fill('9');
  await s.shot('02-add-backup');
  await dialog.getByRole('button', { name: 'Add backup', exact: true }).click();
  await page.getByText(`${BACKUP} is now a backup.`).waitFor();
  await dialog.getByRole('button', { name: 'Pick from the group' }).click();
  await dialog.getByRole('button', { name: IDEA }).waitFor();
  await s.shot('03-pick-an-idea');
  await dialog.getByRole('button', { name: IDEA }).click();
  await page.getByText(`${IDEA} is now a backup.`).waitFor();
  await expectPlan('two backups', PLAN, [BACKUP, IDEA]);
  await s.shot('04-plan-with-backups');

  // the AI's: two ticked, one of them from a second round, added together and taken back together
  await dialog.getByRole('button', { name: 'Suggest an activity' }).click();
  await dialog.getByText('What do you feel like?').waitFor();
  await s.shot('04a-what-they-feel-like');
  await dialog.getByRole('button', { name: 'Music & shows' }).click();
  await dialog.getByLabel('Anything else?').fill('not too expensive');
  await dialog.getByRole('button', { name: 'Suggest activities' }).click();
  await dialog.getByText('Looking for: Music & shows, not too expensive').waitFor();
  await dialog.getByRole('checkbox').first().waitFor();
  const shows = await dialog.getByRole('checkbox').count();
  if (shows !== 1) throw new Error(`asked for shows: ${shows} ideas`);
  await dialog.getByRole('button', { name: 'Change what to look for' }).click();
  await s.shot('04a2-change');
  await dialog.getByRole('button', { name: 'Music & shows' }).click();
  await dialog.getByLabel('Anything else?').fill('');
  await dialog.getByRole('button', { name: 'Suggest activities' }).click();
  await dialog.getByText(`Open at ${AT} on Google Maps`).first().waitFor();
  await dialog.getByRole('checkbox').nth(1).check();
  await s.shot('04b-suggested');
  await dialog.getByRole('button', { name: 'Suggest others' }).click();
  await dialog.getByRole('checkbox').nth(5).check();
  await s.shot('04c-suggested-more');
  await dialog.getByRole('button', { name: 'Add 2 backups' }).click();
  await page.getByText(`2 backups added for ${PLAN}.`).waitFor();
  await dialog.getByText(/^That’s|Add a backup/).first().scrollIntoViewIfNeeded();
  await s.shot('04d-suggested-added');
  const withAi = (await day5()).activities.find((a) => a.id === planId);
  if (withAi.backups.length !== 4) throw new Error(`suggested: ${withAi.backups.length} backups`);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByText('Backups removed. The AI’s ideas are still there.').waitFor();
  await expectPlan('suggested undone', PLAN, [BACKUP, IDEA]);
  // the ideas are back, with the ticks
  await dialog.getByRole('button', { name: 'Suggest an activity' }).click();
  await dialog.getByRole('button', { name: 'Add 2 backups' }).waitFor();
  // also after a reload, as when a phone unloads the tab behind Google Maps
  await page.goto(`${s.base}/trips/${trip}/itinerary?suggest=${planId}`);
  await dialog.getByRole('button', { name: 'Add 2 backups' }).waitFor();
  // closed while it looks for more: a toast says when they're there
  await page.route('**/graphql', async (route) => {
    if (route.request().postData()?.includes('suggestBackups'))
      await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await dialog.getByRole('button', { name: 'Change what to look for' }).click();
  await dialog.getByRole('button', { name: 'Food & drink' }).click();
  await dialog.getByRole('button', { name: 'Suggest activities' }).click();
  await dialog.getByText(/^You can close this/).waitFor();
  await page.keyboard.press('Escape');
  await page.getByText(new RegExp(`backup ideas? for ${PLAN.replace(/[()]/g, '\\$&')}`)).waitFor();
  await s.shot('04e-ready');
  await page.getByRole('button', { name: /^See (it|them)$/ }).click();
  await dialog.getByText('Looking for: Food & drink').waitFor();
  await page.unroute('**/graphql');
  await dialog.getByRole('button', { name: 'Close' }).first().click();
  await page.getByRole('dialog', { name: 'Suggest an activity' }).waitFor({ state: 'detached' });
  // it closes on the plan's own day, which isn't today
  await card(PLAN).waitFor();

  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${day.date.slice(0, 10)}`);
  await card(PLAN).scrollIntoViewIfNeeded();
  await s.shot('05-card');
  await forward();
  await page.waitForTimeout(600);
  await s.shot('06-first-backup');
  await page.getByRole('button', { name: `Do this instead: ${BACKUP}` }).click();
  await page.getByText(`${BACKUP} is now the plan for everyone.`).waitFor();
  await expectPlan('switched', BACKUP, [PLAN, IDEA]);
  await s.shot('07-switched');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByText(`${PLAN} is now the plan for everyone.`).waitFor();
  await expectPlan('undone', PLAN, [BACKUP, IDEA]);

  await forward();
  await page.waitForTimeout(600);
  await card(BACKUP).click();
  await dialog.getByText(`A backup, in case ${PLAN}`).waitFor();
  await s.shot('08-opened-backup');

  // a new plan at that hour is offered as a backup; the switch works by keyboard and keeps focus
  const TAKEN = `QA museum (${viewport})`;
  await page.goto(`${s.base}/trips/${trip}/itinerary?add=${day.date.slice(0, 10)}`);
  await dialog.getByLabel('What').first().fill(TAKEN);
  await dialog.getByLabel('Time', { exact: true }).click();
  await page.getByRole('option', { name: AT.replace(':00', ':30'), exact: true }).click();
  await dialog.locator("label").getByText(`Already planned around then: ${PLAN}`).waitFor();
  await s.shot('08b-offered-as-backup');
  await dialog.getByLabel('Add this as a backup').check();
  await dialog.getByRole('button', { name: 'Add backup', exact: true }).click();
  await page.getByText(`${TAKEN} is now a backup.`).waitFor();
  await expectPlan('third backup', PLAN, [BACKUP, IDEA, TAKEN]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.waitForTimeout(800);
  await expectPlan('third undone', PLAN, [BACKUP, IDEA]);
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${day.date.slice(0, 10)}`);
  await forward();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: `Do this instead: ${BACKUP}` }).press('Enter');
  await page.getByText(`${BACKUP} is now the plan for everyone.`).waitFor();
  await page.waitForTimeout(100);
  const focused = await page.evaluate(() => document.activeElement?.textContent);
  if (focused !== BACKUP) throw new Error(`focus went to ${focused}`);
  // Undo is far from there by Tab, so it has a shortcut
  await page.keyboard.press('Control+z');
  await page.getByText(`${PLAN} is now the plan for everyone.`).waitFor();

  await page.goto(`${s.base}/trips/${trip}/itinerary?activity=${planId}&lang=he`);
  await dialog.getByRole('heading', { name: 'חלופות' }).scrollIntoViewIfNeeded();
  await s.shot('09-plan-hebrew');
  // the ideas from before are still there
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${s.base}/trips/${trip}/itinerary?suggest=${planId}&lang=he`);
  await dialog.getByRole('button', { name: 'קבלת רעיונות' }).waitFor();
  await s.shot('09a-what-they-feel-like-hebrew');
  await dialog.getByRole('button', { name: 'קבלת רעיונות' }).click();
  await dialog.getByRole('checkbox').first().check();
  await s.shot('09b-suggested-hebrew');
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${day.date.slice(0, 10)}&lang=he`);
  await card(PLAN).scrollIntoViewIfNeeded();
  await s.shot('10-card-hebrew');
  await page
    .getByRole('button', { name: phone ? `2 חלופות: ${PLAN}` : `האפשרות הבאה במקום ${PLAN}` })
    .filter({ visible: true })
    .click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: `להחליף לזה: ${BACKUP}` }).click({ trial: true });
  await s.shot('11-first-backup-hebrew');

  // what's done instead of a booked plan leads to the booking, which is off the day (seeded)
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${day.date.slice(0, 10)}&lang=en`);
  const stillBooked = page.getByRole('link', { name: /Surfboard hire.* is still booked/ });
  await stillBooked.filter({ visible: true }).scrollIntoViewIfNeeded();
  if (await page.getByRole('link', { name: /^10:00.*Surfboard hire/ }).count())
    throw new Error('the booking is still on the day');
  await s.shot('11b-still-booked');

  // Overview's board names the backups of what's next (today's evening plans have some, until 20:00)
  await page.goto(`${s.base}/trips/${trip}/overview?lang=en`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForTimeout(1500);
  const onBoard = page.getByRole('link', { name: /^(Backup|\d backups): / }).first();
  if (await onBoard.count()) {
    await onBoard.scrollIntoViewIfNeeded();
    await s.shot('12-overview');
    await onBoard.click();
    await dialog.getByText(/A backup, in case|Backups/).first().waitFor();
  } else s.note('overview', 'nothing with a backup is next at this hour');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.error(e);
} finally {
  const mine = (await day5())?.activities.filter((a) => a.title.includes(`(${viewport})`)) ?? [];
  const ids = new Set([...made, ...mine.flatMap((a) => [...a.backups.map((b) => b.id), a.id])]);
  for (const id of ids)
    await s
      .gql('mutation($id: ID!) { removeActivity(activityId: $id) }', { id })
      .catch(() => undefined);
}
const { dir, problems } = await s.close(verdict);
console.log(`${verdict === 'pass' && !problems.length ? 'PASS' : 'FAIL'} ${dir}`);
if (problems.length) console.log(problems.join('\n'));
process.exit(verdict === 'pass' && !problems.length ? 0 : 1);
