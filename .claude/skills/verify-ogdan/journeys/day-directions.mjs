#!/usr/bin/env node
// Directions for the day: today's row starts from the phone, Day 4's goes from the stay and back,
// a booked show's own link goes where the route does, a day between two stays ends at the next one,
// the day of the flight home leads to its airport,
// each travel row of its day plan opens its own leg (not across the car's pick-up), and a long day splits into parts on a phone.
// Reads the links' addresses; Google's own page isn't opened. Leaves the demo trip as it was.
// Both sizes add stops to Day 4, so run one at a time.
// Usage: node .claude/skills/verify-ogdan/journeys/day-directions.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const s = await openSession({ run: 'day-directions', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
// Google Maps takes fewer stops in a phone's browser, which the page tells by its name.
if (viewport === 'mobile')
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 16) Mobile' }),
  );
const PREFIX = `QA stop (${viewport})`;
let verdict = 'fail';
let trip;

const dialog = page.locator('dialog').last();
const query = async (link) =>
  Object.fromEntries(new URL(await link.getAttribute('href')).searchParams);
const expect = (ok, what, got) => {
  s.note(what, got);
  if (!ok) throw new Error(`${what}: ${JSON.stringify(got)}`);
};

try {
  const { trips } = await s.gql('{ trips { id } }');
  trip = trips[0].id;
  const { trip: t } = await s.gql(`query($id: ID!) { trip(id: $id) { days { id date } } }`, {
    id: trip,
  });
  const [day3, day4] = [t.days[2], t.days[3]];
  const date = day4.date.slice(0, 10);

  await page.goto(`${s.base}/trips/${trip}/itinerary`);
  await page.getByText('Petiscos before the show').filter({ visible: true }).first().waitFor();
  const rest = page.getByRole('link', { name: /^(Directions for the rest of today|Rest of today).*From here/ }).first();
  // with nothing left to go to, it's the way back to the stay
  if (await rest.count()) {
    const q = await query(rest);
    expect(!q.origin && q.destination === '38.7118,-9.1278', 'today, from here to the stay', q);
    await rest.scrollIntoViewIfNeeded();
    await s.shot('01-today');
  } else s.note('today', `nothing left but the way back (${day3.date})`);

  // the plan itself, opened from the day check
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}`);
  // on the board every coming day has it, on a phone the day shown
  // the bike hire has a date but no time, so it comes last; its 5 stops are two parts in a phone's browser
  await page
    .getByText(/From .* and back.* 5\sstops/)
    .filter({ visible: true })
    .first()
    .waitFor();
  await s.shot('02-day-4');
  await page.getByRole('button', { name: /^Day plan for Day 4/ }).filter({ visible: true }).click();
  const links = dialog.getByRole('link', { name: /^(Directions for the day|Part \d)/ });
  const [whole, end] = [await query(links.first()), await query(links.last())];
  expect(
    whole.origin === '38.7118,-9.1278' && end.destination === whole.origin,
    'Day 4, from the stay and back',
    whole,
  );
  const legs = dialog.getByRole('listitem').getByRole('link', { name: /Directions/ });
  // the castle from the stay and Belém's two, not across the pick-up between them or the bike hire after them
  expect((await legs.count()) === 2, 'travel rows with their own directions', await legs.count());
  const middle = await query(legs.nth(1));
  expect(
    middle.origin_place_id === 'demo_jeronimos' &&
      middle.destination_place_id === 'demo_torre_de_belem' &&
      middle.travelmode === 'walking',
    'Jerónimos to the tower, on foot',
    middle,
  );
  await s.shot('03-day-plan');

  // a booked show goes to the same place from its own card as on the day's route
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${day3.date.slice(0, 10)}`);
  await page.getByRole('button', { name: /Fado night/ }).filter({ visible: true }).first().click();
  const fado = await query(dialog.getByRole('link', { name: /Directions/ }).first());
  expect(fado.destination === '38.7128,-9.1452', "Fado night, to its booking's place", fado);

  // the day of the flight home, with nothing to go to before it
  const day6 = t.days[5];
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${day6.date.slice(0, 10)}`);
  const airport = page.getByRole('link', { name: /^Directions to .*LIS airport/ }).filter({ visible: true }).first();
  await airport.waitFor();
  const last = await query(airport);
  expect(
    last.origin === '38.7118,-9.1278' && last.destination === 'Lisbon LIS airport',
    'Day 6, from the stay to the airport',
    last,
  );
  await airport.scrollIntoViewIfNeeded();
  await s.shot('03-day-6');

  // the group moves to another stay on Day 4
  await page.route('**/graphql', async (route) => {
    const answer = await route.fetch();
    const body = await answer.json();
    const day = body.data?.trip?.days?.find((d) => d.id === day4.id);
    if (day?.stay) {
      const { booking } = day.stay;
      day.nextStay = {
        ...day.stay,
        isCheckIn: true,
        night: 1,
        booking: {
          ...booking,
          id: 'qa-next',
          title: 'Porto flat',
          place: { ...booking.place, id: 'qa-place', googlePlaceId: 'qa_flat', lat: 41.15, lng: -8.61 },
        },
      };
      day.stay = { ...day.stay, isCheckOut: true, night: 0 };
    }
    await route.fulfill({ response: answer, json: body });
  });
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}`);
  await page.getByText(/From .*ending at .*Porto flat/).filter({ visible: true }).first().waitFor();
  const column = page.locator('div:has(> a, > p)', { hasText: /ending at .*Porto flat/ }).last();
  const ways = column.getByRole('link', { name: /^(Directions|Part \d)/ });
  const [move, there] = [await query(ways.first()), await query(ways.last())];
  expect(
    move.origin === '38.7118,-9.1278' && there.destination === '41.15,-8.61',
    'a day between two stays',
    { move, there },
  );
  await s.shot('04-moving-day');
  await page.unroute('**/graphql');

  for (const [i, location] of ['Alcântara', 'Estrela', 'Chiado'].entries())
    await s.gql(
      `mutation($input: ProposeActivityInput!) { proposeActivity(input: $input) { id } }`,
      { input: { tripId: trip, dayId: day4.id, title: `${PREFIX} ${i + 1}`, location, scheduleNow: true } },
    );
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}`);
  await page.getByText(`${PREFIX} 3`).filter({ visible: true }).first().waitFor();
  await page.getByRole('button', { name: /^Day plan for Day 4/ }).filter({ visible: true }).click();
  await dialog.getByRole('link', { name: /^(Directions for the day|Part 1)/ }).first().waitFor();
  const parts = await dialog.getByRole('link', { name: /^Part \d/ }).count();
  expect(viewport === 'mobile' ? parts > 1 : parts === 0, 'parts of a long day', parts);
  await s.shot('05-long-day');

  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}&lang=he`);
  await page.getByRole('button', { name: /^תוכנית היום ל/ }).filter({ visible: true }).nth(viewport === 'mobile' ? 0 : 3).click();
  await dialog.getByRole('link', { name: /^(הוראות הגעה לכל היום|חלק 1)/ }).first().waitFor();
  await s.shot('06-hebrew');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.error(e);
} finally {
  const { trip: t } = await s
    .gql(`query($id: ID!) { trip(id: $id) { days { activities { id title } } } }`, { id: trip })
    .catch(() => ({ trip: null }));
  for (const { id, title } of t?.days.flatMap((d) => d.activities) ?? [])
    if (title.startsWith(PREFIX))
      await s.gql(`mutation($id: ID!) { removeActivity(activityId: $id) }`, { id });
}
const { dir, problems } = await s.close(verdict);
console.log(`${verdict === 'pass' && !problems.length ? 'PASS' : 'FAIL'} ${dir}`);
if (problems.length) console.log(problems.join('\n'));
process.exit(verdict === 'pass' && !problems.length ? 0 : 1);
