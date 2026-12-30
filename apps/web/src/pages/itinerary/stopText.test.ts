import { describe, expect, it } from 'vitest';
import { bookingsAmong, stopEdit, stopFits, stopLength, stopWhen } from './stopText';

const stop = (activity = {}, rest = {}) => ({
  start: '14:30',
  end: '16:00',
  durationMinutes: 90,
  durationEstimated: false,
  activity: { startTime: '14:30', ...activity },
  ...rest,
});
const part = { startTime: null, partOfDay: 'AFTERNOON' as const };

describe('a stop of the day plan', () => {
  it('says when it is: a guessed length is no end time, a part of the day no time at all', () => {
    expect(stopWhen(stop())).toBe('14:30–16:00');
    expect(stopWhen(stop({}, { durationEstimated: true }))).toBe('14:30');
    expect(stopWhen(stop(part))).toBe('Afternoon');
  });

  it('says how long it takes, and what keeps or frees its time', () => {
    expect(stopLength(stop({ booking: {} }))).toBe('1 h 30 min · booked, time fixed');
    expect(stopLength(stop({ startTime: null }))).toBe('1 h 30 min · any time');
    expect(stopLength(stop({ place: {} }, { durationEstimated: true }))).toBe(
      'About 1 h 30 min (typical)',
    );
    expect(stopLength(stop(part, { durationEstimated: true }))).toBe('Length not set');
  });

  it('says where a part of the day fits only when that is advice', () => {
    expect(stopFits(stop(part), true, false)).toBe('fits around 14:30');
    expect(stopFits(stop(part), false, false)).toBeNull();
    expect(stopFits(stop(part), true, true)).toBeNull();
    expect(stopFits(stop(part, { start: '18:15' }), true, false)).toBeNull();
    expect(stopFits(stop(), true, false)).toBeNull();
  });

  it('names its button after what is missing', () => {
    expect(stopEdit(stop(), true)).toBe('Edit');
    expect(stopEdit(stop(part), true)).toBe('Change time');
    expect(stopEdit(stop({}, { durationEstimated: true }), false)).toBe('Set length');
  });
});

it('puts each booking before the first stop that starts no earlier, and one without a time last', () => {
  const [late, early, never] = [{ start: '15:00' }, { start: '10:00' }, { start: null }];
  expect(bookingsAmong([{ start: '10:00' }, { start: '12:00' }], [never, late, early])).toEqual({
    before: [[early], []],
    after: [late, never],
  });
});
