import { expect, it } from 'vitest';
import { legEnds } from './legEnds';

const place = (lat: number) => ({ lat, lng: 0 });
const stop = ({ activity = {}, ...over }: { activity?: object; [k: string]: unknown }) => ({
  start: '10:00',
  end: '11:00',
  travel: {},
  ...over,
  activity: { title: 'Lunch', ...activity },
});
const [stay, a, b] = [place(1), place(2), place(3)];

it('starts at the stay, then at the stop before', () => {
  const ends = legEnds([stop({ activity: { place: a } }), stop({ activity: { place: b } })], stay);
  expect(ends).toMatchObject({ from: [stay, a], last: b });
});

it('knows no start after a stop without a place', () => {
  expect(legEnds([stop({}), stop({ activity: { place: b } })], stay)).toMatchObject({
    from: [stay, null],
    last: b,
  });
});

it('passes over a plan its part of the day has no room for', () => {
  const noRoom = stop({
    start: '12:00',
    end: '12:00',
    travel: null,
    activity: { place: a, partOfDay: 'MORNING' },
  });
  expect(legEnds([noRoom, stop({ activity: { place: b } })], stay).from).toEqual([stay, stay]);
});

it('knows no start after a booking the planner did not go through', () => {
  const stops = [stop({ activity: { place: a } }), stop({ activity: { place: b } })];
  expect(legEnds(stops, stay, [true, false, false])).toMatchObject({ from: [null, a], last: b });
  expect(legEnds(stops, stay, [false, false, true])).toMatchObject({ from: [stay, a], last: null });
});

it('names the stop a leg is measured from when a booking stands between', () => {
  const stops = [
    stop({ activity: { title: 'Castle', place: a } }),
    stop({ activity: { title: 'Tower', place: b } }),
  ];
  expect(legEnds(stops, stay, [true, true, true])).toMatchObject({
    via: [null, 'Castle'],
    lastVia: 'Tower',
  });
  expect(legEnds(stops, stay)).toMatchObject({ via: [null, null], lastVia: null });
  const noRoom = { start: '12:00', end: '12:00', travel: null, activity: { partOfDay: 'MORNING' } };
  const passed = [stops[0]!, stop(noRoom), stops[1]!];
  expect(legEnds(passed, stay, [false, true]).via).toEqual([null, 'Castle', 'Castle']);
});
