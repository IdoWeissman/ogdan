import { expect, it } from 'vitest';
import type { ItineraryActivity } from './queries';
import { homeOfNight, routeOfDay } from './routeOfDay';

type Args = Parameters<typeof routeOfDay>[0];
const place = (id: string, lat: number) => ({ id, googlePlaceId: id, lat, lng: -9 });
const stay = (id: string, lat: number, over: object = {}) =>
  ({
    night: 2,
    nights: 3,
    isCheckIn: false,
    isCheckOut: false,
    ...over,
    booking: { id, title: id, location: null, address: null, place: place(id, lat) },
  }) as unknown as NonNullable<NonNullable<Args['day']>['stay']>;
const home = stay('home', 38.71);
const moving = {
  date: '2026-12-28',
  stay: stay('home', 38.71, { isCheckOut: true }),
  nextStay: stay('flat', 38.72, { isCheckIn: true }),
  bookingEntries: [],
};
const free = { date: '2026-12-28', stay: home, nextStay: null, bookingEntries: [] };
const route = (over: Partial<Args>) =>
  routeOfDay({
    rows: [],
    days: over.day ? [over.day] : [],
    nowTime: '12:00',
    byId: new Map(),
    outIds: new Set(),
    destination: 'Lisbon, Portugal',
    ...over,
  })?.route;

it('has a way back on a free day only today, from the evening', () => {
  expect(route({ day: free, isToday: true })).toBeUndefined();
  expect(route({ day: free, nowTime: '19:00' })).toBeUndefined();
  expect(route({ day: free, isToday: true, nowTime: '18:00' })).toMatchObject({ toStay: 'home' });
});

it('leads to the next stay on the day the group moves, and after midnight', () => {
  expect(route({ day: moving, isToday: true })).toMatchObject({ toStay: 'flat' });
  expect(homeOfNight(moving, [moving], '00:40', [], '')).toMatchObject({ toStay: 'flat' });
  expect(homeOfNight(free, [free], '00:40', [], '')).toMatchObject({ toStay: 'home' });
});

it('ends at the airport of the leg that leaves that day', () => {
  const plan = { id: 'a', title: 'Museum', location: null, place: place('a', 38.73) };
  const flight = {
    kind: 'BOOKING',
    time: '17:40',
    booking: { id: 'f', type: 'FLIGHT', title: 'Flights', location: null, address: null },
    segment: { id: 's', fromCode: 'LIS', fromName: 'Lisbon', toCode: 'TLV' },
  };
  const rows = [
    { entry: { kind: 'activity', id: 'a', time: '10:00' }, state: 'next' },
    { entry: { kind: 'booking', entry: flight, time: '17:40' }, state: 'ahead' },
  ] as unknown as Args['rows'];
  const r = route({
    day: { ...moving, nextStay: null },
    rows,
    byId: new Map([['a', plan as unknown as ItineraryActivity]]),
    isToday: true,
  })!;
  expect(r).toMatchObject({ stops: 1, toRide: 'LIS airport' });
  expect(r.rides.until).toBe('17:40 LIS → TLV');
  expect(new URL(r.parts[0]!.url).searchParams.get('destination')).toBe('Lisbon LIS airport');
});

it("follows the day plan's order there, bookings by their time", () => {
  const plan = (id: string, lat: number) => ({
    id,
    title: id,
    location: null,
    place: place(id, lat),
  });
  const show = {
    kind: 'BOOKING',
    time: '15:00',
    booking: { id: 'b', type: 'SHOW', title: 'show', location: null, address: null },
    segment: null,
  };
  Object.assign(show.booking, { place: place('show', 38.74) });
  const rows = [
    { entry: { kind: 'activity', id: 'coffee', time: null, part: 'MORNING' }, state: 'ahead' },
    { entry: { kind: 'activity', id: 'palace', time: '09:00' }, state: 'ahead' },
    { entry: { kind: 'booking', entry: show, time: '15:00' }, state: 'ahead' },
    { entry: { kind: 'activity', id: 'new', time: null }, state: 'untimed' },
  ] as unknown as Args['rows'];
  const byId = new Map(
    [plan('coffee', 38.72), plan('palace', 38.73), plan('new', 38.75)].map(
      (a) => [a.id, a as unknown as ItineraryActivity] as const,
    ),
  );
  const ids = (planned?: Args['planned']) =>
    new URL(route({ day: free, rows, byId, planned })!.parts[0]!.url).searchParams
      .get('waypoint_place_ids')!
      .split('|');
  expect(ids()).toEqual(['coffee', 'palace', 'show', 'new']);
  const planned = [
    { activity: { id: 'palace' }, start: '09:00' },
    { activity: { id: 'coffee' }, start: '15:30' },
  ] as unknown as Args['planned'];
  expect(ids(planned)).toEqual(['palace', 'show', 'coffee', 'new']);
});

it('after the flight home, no way leads back to the stay, that day or the night after', () => {
  const flight = {
    kind: 'BOOKING',
    time: '17:40',
    booking: { id: 'f', type: 'FLIGHT', title: 'Flights', location: null, address: null },
    segment: { id: 's', fromCode: 'LIS', fromName: 'Lisbon', toCode: 'TLV', toName: 'Tel Aviv' },
  };
  const day = { ...free, bookingEntries: [flight] } as unknown as NonNullable<Args['day']>;
  const row = (state: string) =>
    [
      { entry: { kind: 'booking', entry: flight, time: '17:40' }, state },
    ] as unknown as Args['rows'];
  const at = (nowTime: string, state: string) =>
    route({ day, isToday: true, nowTime, rows: row(state) });
  expect(at('12:00', 'ahead')).toMatchObject({ toRide: 'LIS airport', stops: 0 });
  // its own card has the way
  expect(at('12:00', 'next')).toBeUndefined();
  expect(at('18:00', 'now')).toBeUndefined();
  expect(at('23:30', 'done')).toBeUndefined();
  expect(homeOfNight(day, [day], '00:40', [], '')).toBeNull();
  // a plan without a time that stands for it is over when it has left
  const plan = {
    id: 'p',
    title: 'Flight home',
    location: null,
    place: null,
    booking: {
      type: 'FLIGHT',
      segments: [{ ...flight.segment, departLocal: '2026-12-28T17:40' }],
    },
  } as unknown as ItineraryActivity;
  const planned = (nowTime: string) =>
    route({
      day,
      isToday: true,
      nowTime,
      byId: new Map([['p', plan]]),
      rows: [
        { entry: { kind: 'activity', id: 'p', time: null }, state: 'untimed' },
      ] as unknown as Args['rows'],
    });
  expect(planned('12:00')?.rides.until).toBe('17:40 Flight home');
  expect(planned('23:30')).toBeUndefined();
});
