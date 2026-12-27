import { describe, expect, it } from 'vitest';
import { eventSpan } from '../src/bookings/calendar.js';
import { reconcile } from '../src/bookings/parse/index.js';
import { draftsFromJsonLd } from '../src/bookings/parse/schemaOrg.js';
import { toBookingData } from '../src/bookings/service.js';
import { localToInstant } from '../src/lib/time.js';

const TZ = 'Europe/Lisbon';

describe('saving a date without a time', () => {
  const save = (startLocal: string | null, endLocal: string | null = null) =>
    toBookingData({ type: 'OTHER', title: 'Ski hire', startLocal, endLocal }, TZ).data;

  it('remembers which of the two has a time', () => {
    expect(save('2027-01-15')).toMatchObject({
      startsAt: localToInstant('2027-01-15', TZ),
      startHasTime: false,
      status: 'CONFIRMED',
    });
    expect(save('2027-01-15T00:00')).toMatchObject({ startHasTime: true });
    expect(save('2027-01-15T10:00', '2027-01-18')).toMatchObject({
      startHasTime: true,
      endHasTime: false,
    });
  });

  it('compares only the days when a time is missing', () => {
    expect(() => save('2027-01-15T10:00', '2027-01-15')).not.toThrow();
    expect(() => save('2027-01-15T10:00', '2027-01-14')).toThrow('End must be after the start.');
    expect(() => save('2027-01-15T10:00', '2027-01-15T09:00')).toThrow();
  });
});

describe('a booking in the calendar feed', () => {
  const span = (type: string, start: string, end: string | null) =>
    eventSpan(
      {
        type,
        startsAt: localToInstant(start, TZ),
        endsAt: end ? localToInstant(end, TZ) : null,
        startHasTime: start.length > 10,
        endHasTime: !end || end.length > 10,
      },
      TZ,
    );
  const day = (d: string) => new Date(`${d}T00:00:00Z`);

  it('takes whole days when it has no start time', () => {
    expect(span('OTHER', '2027-05-14', null)).toEqual({
      start: day('2027-05-14'),
      end: day('2027-05-15'),
      allDay: true,
    });
    expect(span('OTHER', '2027-05-14', '2027-05-16').end).toEqual(day('2027-05-17'));
    // The check-out day isn't slept in.
    expect(span('STAY', '2027-05-14', '2027-05-16').end).toEqual(day('2027-05-16'));
  });

  it('keeps its hours when it has them', () => {
    expect(span('TOUR', '2027-05-14T10:00', '2027-05-14T12:30')).toEqual({
      start: localToInstant('2027-05-14T10:00', TZ),
      end: localToInstant('2027-05-14T12:30', TZ),
      allDay: false,
    });
    expect(span('TOUR', '2027-05-14T10:00', '2027-05-14').end).toEqual(
      localToInstant('2027-05-14T12:00', TZ),
    );
  });
});

describe('dates in an email’s structured data', () => {
  const block = (checkinTime: string, checkoutTime: string) =>
    draftsFromJsonLd(
      `<script type="application/ld+json">${JSON.stringify({
        '@type': 'LodgingReservation',
        reservationNumber: 'QX-4471',
        reservationFor: { '@type': 'LodgingBusiness', name: 'Example Suites' },
        checkinTime,
        checkoutTime,
      })}</script>`,
    );
  const midnight = block('2027-05-14T00:00:00', '2027-05-17T00:00:00');

  it('reads a midnight check-in as a date without a time', () => {
    expect(midnight[0]).toMatchObject({ startLocal: '2027-05-14', endLocal: '2027-05-17' });
    expect(block('2027-05-14T15:00:00', '2027-05-17T11:00:00')[0]).toMatchObject({
      startLocal: '2027-05-14T15:00',
    });
  });

  it('keeps the time the model read for the same day', () => {
    const ai = [{ ...midnight[0]!, startLocal: '2027-05-14T15:00', endLocal: '2027-05-18T11:00' }];
    expect(reconcile(ai, midnight, [], { exact: true })[0]).toMatchObject({
      startLocal: '2027-05-14T15:00',
      endLocal: '2027-05-17',
    });
  });
});
