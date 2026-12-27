#!/usr/bin/env node
// Bookings: gear hire sits under the Other filter, not under Dining, and a booking with only a date
// says "Time not set", never 00:00 (list, booking page and itinerary).
// Usage: node .claude/skills/verify-ogdan/journeys/booking-filters.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'booking-filters', viewport });
const { page } = s;
const HIRE = 'Surfboard hire, Carcavelos';
const NO_TIME = 'Bike hire, Belém';
const never00 = async (where) => {
  if ((await page.locator('main').innerText()).includes('00:00')) throw new Error(`00:00 on ${where}`);
};
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id bookings { id title type startLocal } } }');
  const trip = trips.find((t) => t.bookings.some((b) => b.title === HIRE));
  s.note('stored', trip.bookings.find((b) => b.title === HIRE));
  await page.goto(`${s.base}/trips/${trip.id}/bookings`);
  const pill = (name) => page.getByRole('button', { name: new RegExp(`^${name}`) });
  const hire = page.getByText(HIRE).filter({ visible: true });
  await pill('Dining').click();
  await page.waitForURL(/type=DINING/);
  // The seeded dinner was yesterday, so it's folded under Earlier.
  await page.getByRole('button', { name: /^Earlier/ }).waitFor();
  await page.getByRole('button', { name: /^Dining/, pressed: true }).waitFor();
  await hire.first().waitFor({ state: 'hidden', timeout: 5000 }); // gear hire isn't dining
  await s.shot('01-dining');
  await pill('Other').click();
  await hire.first().waitFor();
  await page.getByText(/Time not set/).filter({ visible: true }).first().waitFor();
  await never00('the list');
  await s.shot('02-other');
  await page.goto(`${s.base}/trips/${trip.id}/bookings?type=OTHER&lang=he`);
  await page.getByRole('button', { name: /^אחר/ }).waitFor();
  await hire.first().waitFor();
  await page.getByText(/לא נקבעה שעה/).filter({ visible: true }).first().waitFor();
  await s.shot('03-other-hebrew');
  const bike = trip.bookings.find((b) => b.title === NO_TIME);
  s.note('no time', bike);
  if (bike.startLocal.length !== 10) throw new Error(`saved with a time: ${bike.startLocal}`);
  await page.goto(`${s.base}/trips/${trip.id}/bookings/${bike.id}?lang=en`);
  await page.getByText(NO_TIME).filter({ visible: true }).first().waitFor();
  await never00('the booking page');
  await s.shot('04-booking-no-time');
  await page.goto(`${s.base}/trips/${trip.id}/itinerary?day=${bike.startLocal}`);
  await page.getByText(NO_TIME).filter({ visible: true }).first().waitFor();
  await never00('the itinerary');
  await s.shot('05-itinerary-no-time');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} booking-filters (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
