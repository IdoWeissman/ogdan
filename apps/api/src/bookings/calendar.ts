import { Router } from 'express';
import ical, { ICalCalendarMethod } from 'ical-generator';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import { dateKey, localDate, localToInstant } from '../lib/time.js';

const LABEL: Record<string, string> = {
  FLIGHT: 'Flight',
  STAY: 'Stay',
  EVENT: 'Event',
  ATTRACTION: 'Attraction',
  TOUR: 'Tour',
  TRANSPORT: 'Transport',
  CAR_RENTAL: 'Car rental',
  DINING: 'Dining',
  OTHER: 'Booking',
};

const PART = { MORNING: 'Morning', AFTERNOON: 'Afternoon', EVENING: 'Evening' };

/**
 * When a booking without legs is on the calendar. With no start time it takes whole days: from its
 * first to its last (a stay's check-out day isn't slept in). All-day dates are UTC midnights, and the
 * end of an all-day event is the day after its last.
 */
export function eventSpan(
  b: {
    type: string;
    startsAt: Date;
    endsAt: Date | null;
    startHasTime: boolean;
    endHasTime: boolean;
  },
  tz: string,
) {
  const day = (at: Date, plus = 0) =>
    new Date(Date.parse(`${localDate(at, tz)}T00:00:00Z`) + plus * 86_400_000);
  if (!b.startHasTime) {
    const first = day(b.startsAt);
    const last = b.endsAt ? day(b.endsAt, b.type === 'STAY' ? 0 : 1) : first;
    return { start: first, end: last > first ? last : day(b.startsAt, 1), allDay: true };
  }
  const usual = new Date(b.startsAt.getTime() + 2 * 3_600_000);
  if (!b.endsAt) return { start: b.startsAt, end: usual, allDay: false };
  if (b.endHasTime || b.type === 'STAY') return { start: b.startsAt, end: b.endsAt, allDay: false };
  // An end that is only a date: that day counts whole, unless it is the day it starts.
  const sameDay = localDate(b.endsAt, tz) === localDate(b.startsAt, tz);
  const end = sameDay ? usual : new Date(b.endsAt.getTime() + 86_400_000);
  return { start: b.startsAt, end, allDay: false };
}

/**
 * Read-only iCalendar feed: GET /cal/:token.ics?include=bookings,activities,proposals
 * The token is a per-trip secret that owners can reset.
 */
export function calendarRouter(env: Env, db: Db) {
  const router = Router();
  router.get('/cal/:token.ics', async (req, res) => {
    const trip = await db.trip.findUnique({
      where: { calendarToken: String(req.params.token) },
      include: {
        bookings: { include: { segments: { orderBy: { position: 'asc' } } } },
        activities: {
          where: { status: { in: ['SCHEDULED', 'PROPOSED'] } },
          include: { day: true },
        },
      },
    });
    if (!trip) {
      res.status(404).type('text/plain').send('Calendar not found');
      return;
    }
    const include = new Set(String(req.query.include ?? 'bookings,activities').split(','));
    const cal = ical({
      name: trip.name,
      method: ICalCalendarMethod.PUBLISH,
      prodId: '//Ogdan//Trip calendar//EN',
      ttl: 60 * 60,
    });
    const tripLink = `${env.WEB_ORIGIN}/trips/${trip.id}`;

    if (include.has('bookings')) {
      for (const b of trip.bookings) {
        if (b.status === 'CANCELLED') continue;
        const ref = b.confirmationCode ? `Confirmation: ${b.confirmationCode}` : null;
        const desc = (extra: (string | null)[]) =>
          [
            ...extra,
            ref,
            b.bookingUrl && `Manage: ${b.bookingUrl}`,
            `Ogdan: ${tripLink}/bookings/${b.id}`,
          ]
            .filter(Boolean)
            .join('\n');
        if (b.segments.length) {
          for (const s of b.segments) {
            cal.createEvent({
              id: `${b.id}-${s.position}@ogdan`,
              start: s.departsAt,
              end: s.arrivesAt ?? new Date(s.departsAt.getTime() + 3_600_000),
              summary:
                `${LABEL[b.type]} ${s.number ?? ''} ${s.fromCode ?? s.fromName ?? ''} → ${s.toCode ?? s.toName ?? ''}`
                  .replace(/\s+/g, ' ')
                  .trim(),
              location: s.fromName ?? s.fromCode ?? undefined,
              description: desc([b.provider]),
            });
          }
        } else if (b.startsAt) {
          cal.createEvent({
            id: `${b.id}@ogdan`,
            ...eventSpan({ ...b, startsAt: b.startsAt }, b.timeZone ?? trip.timeZone),
            summary: b.type === 'STAY' ? `Stay · ${b.title}` : b.title,
            location: b.address ?? b.location ?? undefined,
            description: desc([b.provider, b.travellers ? `${b.travellers} people` : null]),
          });
        }
      }
    }

    for (const a of trip.activities) {
      const wanted =
        a.status === 'SCHEDULED' ? include.has('activities') : include.has('proposals');
      if (!wanted || !a.day) continue;
      const date = dateKey(a.day.date);
      const named = a.partOfDay ? `${PART[a.partOfDay]}: ${a.title}` : a.title;
      const summary = a.status === 'PROPOSED' ? `Idea: ${named}` : named;
      const description = [a.description, a.link, `${tripLink}/itinerary`]
        .filter(Boolean)
        .join('\n');
      if (a.startTime) {
        const start = localToInstant(`${date}T${a.startTime}`, trip.timeZone);
        cal.createEvent({
          id: `${a.id}@ogdan`,
          start,
          end: new Date(start.getTime() + 3_600_000),
          summary,
          location: a.location ?? undefined,
          description,
        });
      } else {
        cal.createEvent({
          id: `${a.id}@ogdan`,
          start: new Date(`${date}T00:00:00Z`),
          allDay: true,
          summary,
          location: a.location ?? undefined,
          description,
        });
      }
    }

    res.setHeader('Cache-Control', 'private, max-age=300');
    res.type('text/calendar; charset=utf-8').send(cal.toString());
  });
  return router;
}
