import { expect, it } from 'vitest';
import type { Column } from './Board';
import { hourPassed } from '../../lib/partOfDay';
import { dayOptions, firstDayAhead, moveOptions } from './days';

const column = (n: number, today: number) =>
  ({
    id: `d${n}`,
    label: `Day ${n}`,
    sublabel: `Dec ${21 + n}`,
    day: {},
    isToday: n === today,
    isPast: n < today,
  }) as unknown as Column;
const unplanned = { id: 'unplanned', label: 'Unplanned', sublabel: 'No day yet' } as Column;
const trip = [unplanned, ...[1, 2, 3, 4].map((n) => column(n, 3))];

it('lists the days in order, with Unplanned after them all', () => {
  expect(dayOptions(trip).map((o) => o.value)).toEqual(['d1', 'd2', 'd3', 'd4', 'unplanned']);
});

it('moves a plan to the days that are not over, or to any once all are', () => {
  expect(moveOptions(trip, 'd3').map((o) => o.value)).toEqual(['d4', 'unplanned']);
  // not to today at an hour that has passed
  expect(moveOptions(trip, 'd1', true).map((o) => o.value)).toEqual(['d4', 'unplanned']);
  const over = [unplanned, column(1, 3), column(2, 3)];
  expect(moveOptions(over, 'unplanned').map((o) => o.value)).toEqual(['d1', 'd2']);
});

it('opens at the first day that is not over, other than its own', () => {
  expect(firstDayAhead(trip, 'd3')).toBe('d4');
  expect(firstDayAhead(trip, 'unplanned')).toBe('d3');
  expect(firstDayAhead(trip, 'unplanned', true)).toBe('d4');
  expect(firstDayAhead([column(1, 3)], 'unplanned')).toBeUndefined();
});

it('knows when it is too late for a plan today', () => {
  expect(hourPassed({ startTime: '10:00' }, '10:00')).toBe(true);
  expect(hourPassed({ startTime: '10:00' }, '09:59')).toBe(false);
  expect(hourPassed({ partOfDay: 'AFTERNOON' }, '17:59')).toBe(false);
  expect(hourPassed({ partOfDay: 'AFTERNOON' }, '18:00')).toBe(true);
  expect(hourPassed({}, '23:00')).toBe(false);
});
