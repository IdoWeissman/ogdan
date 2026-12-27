#!/usr/bin/env node
// The trip assistant (Ask): a question answered with a source, an expense suggested and confirmed,
// the source opened. Needs ASSISTANT_DRIVER=demo (up.sh sets it). Deletes the expense it adds.
// Usage: node .claude/skills/verify-ogdan/journeys/trip-assistant.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'trip-assistant', viewport });
const { page } = s;
const expenses = async (id) =>
  (await s.gql('query($id: ID!) { trip(id: $id) { expenses { id description } } }', { id })).trip
    .expenses;
let trip;
let before;
let verdict = 'fail';
try {
  trip = (await s.gql('{ trips { id name } }')).trips.find((t) => t.name === 'Lisbon with the crew');
  before = new Set((await expenses(trip.id)).map((e) => e.id));
  await page.goto(`${s.base}/trips/${trip.id}/overview`);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Trip assistant' });
  await panel.getByRole('button', { name: 'Where are we staying?' }).click();
  await panel.getByText('Sources').waitFor();
  await s.shot('01-answer');
  await panel.getByLabel('Ask about this trip').fill('Add an 18 euro taxi expense');
  await panel.getByRole('button', { name: 'Send' }).click();
  await panel.getByRole('button', { name: 'Confirm' }).waitFor();
  await s.shot('02-suggestion');
  if ((await expenses(trip.id)).length !== before.size) throw new Error('saved before Confirm');
  await panel.getByRole('button', { name: 'Confirm' }).click();
  await panel.getByText('Added to the trip').waitFor();
  const added = (await expenses(trip.id)).filter((e) => !before.has(e.id));
  if (added.length !== 1 || added[0].description !== 'Taxi')
    throw new Error(`added ${JSON.stringify(added)}`);
  s.note('added', added);
  await panel.getByRole('link', { name: /Casa do Largo, Alfama$/ }).last().click();
  await page.waitForURL(/\/bookings\/[0-9a-f-]{36}$/);
  await s.shot('03-source');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  if (before)
    for (const e of await expenses(trip.id))
      if (!before.has(e.id))
        await s
          .gql('mutation($id: ID!) { deleteExpense(id: $id) }', { id: e.id })
          .catch((err) => s.note('cleanup failed', String(err)));
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} trip-assistant (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
