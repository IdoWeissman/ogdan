#!/usr/bin/env node
// Import places: paste a text, let the demo AI find the places in it, add two as plans on a day,
// prove them in the API and undo it; then add one as an idea from Proposals. The last screenshot
// is Google Maps links in Hebrew, opened by address.
// Usage: node .claude/skills/verify-ogdan/journeys/import-places.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'import-places', viewport });
const { page } = s;
const LINKS = ['Time+Out+Market', 'LX+Factory', 'Jer%C3%B3nimos+Monastery'].map(
  (name) => `https://www.google.com/maps/place/${name}/`,
);
const ACTIVITIES =
  'query($id: ID!) { trip(id: $id) { days { id position activities { ...a } } unplannedActivities { ...a } proposals { ...a } } } fragment a on Activity { id title status place { id } }';
const all = (trip) => [
  ...trip.days.flatMap((d) => d.activities.map((a) => ({ ...a, day: d.position + 1 }))),
  ...trip.unplannedActivities,
  ...trip.proposals,
];
let tripId;
let before = new Set();
let verdict = 'fail';
const added = async () => {
  const { trip } = await s.gql(ACTIVITIES, { id: tripId });
  return all(trip).filter((a) => !before.has(a.id));
};
const until = async (what, ok) => {
  for (let i = 0; i < 20; i++) {
    if (ok(await added())) return;
    await page.waitForTimeout(250);
  }
  throw new Error(`never: ${what}`);
};
try {
  const { trips } = await s.gql('{ trips { id name } }');
  tripId = trips[0].id;
  const { trip } = await s.gql(ACTIVITIES, { id: tripId });
  before = new Set(all(trip).map((a) => a.id));

  await page.goto(`${s.base}/trips/${tripId}/itinerary`);
  await page.getByRole('button', { name: 'Import places' }).click();
  await page
    .getByRole('textbox', { name: 'Text or Google Maps links' })
    .fill('Two days in Lisbon: Belém Tower, lunch at Time Out Market, LX Factory, then pastéis.');
  await s.shot('01-pasted');
  await page.getByRole('button', { name: 'Find places' }).click();
  await page.getByRole('list', { name: 'Places found' }).waitFor();
  await s.shot('02-found');
  for (const box of await page.getByRole('dialog').getByRole('checkbox').all())
    await box.setChecked(false);
  await page.getByRole('checkbox', { name: 'Time Out Market' }).check();
  await page.getByRole('checkbox', { name: 'LX Factory' }).check();
  await page.getByRole('radio', { name: 'Plans' }).click();
  await page.getByRole('combobox', { name: 'Day' }).click();
  await page.getByRole('option', { name: /^Day 5/ }).click();
  await page.getByRole('button', { name: 'Add 2 places' }).scrollIntoViewIfNeeded();
  await s.shot('03-chosen');
  await page.getByRole('button', { name: 'Add 2 places' }).click();
  await page.getByText(/^2 places added: Day 5/).waitFor();
  await s.shot('04-added');
  const plans = await added();
  if (plans.length !== 2 || plans.some((a) => a.day !== 5 || !a.place))
    throw new Error(`stored ${JSON.stringify(plans)}`);
  s.note('stored', plans);
  await page.getByRole('button', { name: 'Undo' }).click();
  await until('undone', (a) => a.length === 0);

  await page.goto(`${s.base}/trips/${tripId}/proposals`);
  await page.getByRole('button', { name: 'Import places' }).click();
  await page.getByRole('textbox', { name: 'Text or Google Maps links' }).fill(LINKS[1]);
  await page.getByRole('button', { name: 'Find places' }).click();
  // unticked when an earlier run already added it
  await page.getByRole('checkbox', { name: 'LX Factory' }).check();
  await page.getByRole('button', { name: 'Add 1 place' }).click();
  await page.getByText('1 idea added to Proposals.').waitFor();
  await until('an idea', (a) => a.length === 1 && a[0].status === 'PROPOSED');
  await s.shot('05-idea');

  await page.goto(
    `${s.base}/trips/${tripId}/itinerary?lang=he&import=${encodeURIComponent(LINKS.join('\n'))}`,
  );
  await page.getByRole('dialog').getByRole('checkbox').first().waitFor();
  await s.shot('06-hebrew');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.log(String(e));
} finally {
  for (const a of tripId && before.size ? await added().catch(() => []) : []) {
    // an idea can only be declined
    const undo = a.status === 'PROPOSED' ? 'declineActivity(activityId: $id) { id }' : 'removeActivity(activityId: $id)';
    await s
      .gql(`mutation($id: ID!) { ${undo} }`, { id: a.id })
      .catch((e) => s.note('left behind', String(e)));
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} import-places (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
