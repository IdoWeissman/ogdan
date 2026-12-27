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
};
const free = { date: '2026-12-28', stay: home, nextStay: null };
const route = (over: Partial<Args>) =>
  routeOfDay({
    rows: [],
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
  expect(homeOfNight(moving, '00:40', [], '')).toMatchObject({ toStay: 'flat' });
  expect(homeOfNight(free, '00:40', [], '')).toMatchObject({ toStay: 'home' });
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
