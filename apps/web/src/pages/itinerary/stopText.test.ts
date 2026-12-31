import { describe, expect, it } from 'vitest';
import {
  bookedLine,
  bookingsAmong,
  fixedBooking,
  stopEdit,
  stopFits,
  stopLength,
  stopWhen,
  whyNoArrange,
  undoOrder,
  stopWas,
  suggestedAbout,
} from './stopText';

const stop = (activity = {}, rest = {}) => ({
  start: '14:30',
  end: '16:00',
  durationMinutes: 90,
  durationEstimated: false,
  activity: { startTime: '14:30', ...activity },
  ...rest,
});
const part = { startTime: null, partOfDay: 'AFTERNOON' as const };

describe('a booking on the day plan', () => {
  const booking = { id: 'b', title: 'Flight home', endLocal: '2030-05-01T18:00' };
  const leg = { id: 's', fromCode: 'LIS', toCode: 'TLV', arriveLocal: '2030-05-01T23:10' };

  it('goes by its route when it has one, and by its own title otherwise', () => {
    expect(fixedBooking({ kind: 'BOOKING', time: '17:40', booking, segment: leg })).toMatchObject({
      title: 'LIS → TLV',
      start: '17:40',
      end: '23:10',
    });
    expect(fixedBooking({ kind: 'BOOKING', booking })).toMatchObject({
      title: 'Flight home',
      start: null,
      end: '18:00',
    });
  });

  it("has no range for a car's return", () => {
    expect(fixedBooking({ kind: 'DROP_OFF', time: '18:00', booking }).end).toBeNull();
  });

  it('tells collecting a car from returning it', () => {
    const car = { id: 'c', title: 'Drive Example' };
    const [pickUp, back] = (['PICK_UP', 'DROP_OFF'] as const).map((kind) =>
      fixedBooking({ kind, time: '10:00', booking: car }),
    );
    expect(pickUp!.title).toBe('Car pick-up');
    expect(back!.title).toBe('Car return');
    expect(bookedLine(back!)).toBe('Drive Example · Booked, time fixed');
  });

  it('claims no fixed time when it has none', () => {
    expect(bookedLine({ start: null, detail: null })).toBe('Booked');
  });
});

describe('a stop of the day plan', () => {
  it('says when it is: a guessed length is no end time, a part of the day no time at all', () => {
    expect(stopWhen(stop())).toBe('14:30–16:00');
    expect(stopWhen(stop({}, { durationEstimated: true }))).toBe('14:30');
    expect(stopWhen(stop(part))).toBe('Afternoon');
  });

  it('says how long it takes, and what keeps or frees its time', () => {
    expect(stopLength(stop({ booking: {} }))).toBe('1 h 30 min · booked, time fixed');
    expect(stopLength(stop({ booking: {}, startTime: null }))).toBe('1 h 30 min · booked');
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
    expect(stopEdit(stop({}, { durationEstimated: true }), false)).toBe('Edit');
  });
});

it('puts each booking before the first stop that starts no earlier, and one without a time last', () => {
  const [late, early, never] = [{ start: '15:00' }, { start: '10:00' }, { start: null }];
  expect(bookingsAmong([{ start: '10:00' }, { start: '12:00' }], [never, late, early])).toEqual({
    before: [[early], []],
    after: [late, never],
  });
});

describe('a suggested order', () => {
  const at = (startTime: string | null, start: string, rest = {}) => ({
    start,
    activity: { id: 'a', startTime, ...rest },
  });

  it('says the old time only when it changes', () => {
    expect(stopWas(at('13:00', '10:30'))).toBe('was 13:00');
    expect(stopWas(at('10:30', '10:30'))).toBeNull();
    expect(stopWas(at(null, '10:30'))).toBeNull();
    expect(stopWas(at(null, '14:00', { partOfDay: 'AFTERNOON' }))).toBeNull();
  });

  it('names where a leg starts, with its capitals', () => {
    const leg = { minutes: 40, mode: 'TRANSIT' as const, estimated: true };
    const moved = { ...at('13:00', '10:30'), travel: leg };
    expect(suggestedAbout(moved, false, 'Belém Tower')).toBe(
      'was 13:00 · about 40 min by transit from Belém Tower',
    );
    expect(suggestedAbout(moved, true, null)).toBe(
      'was 13:00 · about 40 min by transit from the stay',
    );
  });

  it('is undone with the times the day had, beside the ones it was given', () => {
    const before = [{ id: 'a', startTime: '13:00' }, { id: 'b' }];
    expect(
      undoOrder(before, [
        { id: 'b', startTime: '10:00' },
        { id: 'a', startTime: '11:00' },
      ]),
    ).toEqual([
      { activityId: 'a', startTime: '13:00', arrangedTime: '11:00' },
      { activityId: 'b', startTime: null, arrangedTime: '10:00' },
    ]);
  });

  it('says why a day has no Arrange this day', () => {
    const [here, nowhere] = [at(null, '10:00', { place: {} }), at(null, '12:00')];
    const booked = at(null, '10:00', { place: {}, booking: {} });
    expect(whyNoArrange([])).toBeNull();
    expect(whyNoArrange([here, here])).toBeNull();
    const evening = at(null, '18:00', { partOfDay: 'EVENING' });
    expect(whyNoArrange([here, nowhere])).toMatch(/^Add places/);
    // places wouldn't help these
    expect(whyNoArrange([nowhere])).toMatch(/^Arranging/);
    expect(whyNoArrange([evening, evening])).toMatch(/^Arranging/);
    expect(whyNoArrange([here, booked])).toMatch(/^Arranging this day needs two plans/);
    expect(whyNoArrange([here])).toMatch(/^Arranging this day needs two plans/);
  });
});
