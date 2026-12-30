#!/usr/bin/env node
// Arrange this day: Day 4's suggested order goes around the car's pick-up, says the old times and
// that it's for everyone, and Undo puts the day back. Leaves the demo trip as it was.
// Usage: node .claude/skills/verify-ogdan/journeys/arrange-day.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const s = await openSession({ run: 'arrange-day', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
let verdict = 'fail';
const dialog = page.locator('dialog').last();
const expect = (ok, what, got) => {
  s.note(what, got);
  if (!ok) throw new Error(`${what}: ${JSON.stringify(got)}`);
};

try {
  const { trips } = await s.gql('{ trips { id } }');
  const trip = trips[0].id;
  const times = async () => {
    const { trip: t } = await s.gql(
      `query($id: ID!) { trip(id: $id) { days { date activities { title startTime } } } }`,
      { id: trip },
    );
    return t.days[3];
  };
  const before = await times();
  const date = before.date.slice(0, 10);

  await page.goto(`${s.base}/trips/${trip}/itinerary?plan=${date}&arrange=1`);
  const order = dialog.getByRole('region', { name: 'Suggested order' });
  await order.waitFor();
  const rows = await order.getByRole('listitem').allInnerTexts();
  const starts = rows.map((r) => /^\d\d:\d\d/.exec(r)?.[0]).filter(Boolean);
  expect(rows.some((r) => /10:00[\s\S]*Car pick-up/.test(r)), 'the car is in the order', rows);
  expect(
    starts.every((t) => t.endsWith('0') || t.endsWith('5')),
    'times on the 5 minutes',
    starts,
  );
  expect(
    rows.every((r) => /Car rental/.test(r) || !/^10:[0-3]/.test(r)),
    'nothing while the car is picked up, nor before there is time to get there',
    starts,
  );
  await order.getByText('was 11:00').waitFor();
  await order.getByText('This changes the day for everyone on the trip.').waitFor();
  await s.shot('01-suggested');

  await order.getByRole('button', { name: 'Use this order' }).click();
  await page.getByText(/^Day 4 .* arranged\.$/).waitFor();
  expect(JSON.stringify(await times()) !== JSON.stringify(before), 'the day has changed', '');
  await s.shot('02-arranged');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByText(/is back to the order it had/).waitFor();
  const after = await times();
  expect(JSON.stringify(after) === JSON.stringify(before), 'Undo puts the day back', after);

  await page.goto(`${s.base}/trips/${trip}/itinerary?plan=${date}&arrange=1&lang=he`);
  await dialog.getByRole('region', { name: 'סדר מוצע' }).waitFor();
  await s.shot('03-hebrew');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.error(e);
}
const { dir, problems } = await s.close(verdict);
console.log(`${verdict === 'pass' && !problems.length ? 'PASS' : 'FAIL'} ${dir}`);
if (problems.length) console.log(problems.join('\n'));
process.exit(verdict === 'pass' && !problems.length ? 0 : 1);
