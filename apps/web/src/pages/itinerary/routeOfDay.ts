import {
  atTime,
  bookedPoint,
  bookingStop,
  dayFlight,
  dayRoute,
  MAX_STOPS,
  MAX_STOPS_PHONE_BROWSER,
  planStop,
  stillToGo,
  wayHome,
  type DayRoute,
  type Ride,
  type RoutePoint,
} from '../../lib/dayRoute';
import { arrival, departure, legAt, localTime, type AgendaState } from '../../lib/bookings';
import { PART_OF_DAY } from '../../lib/partOfDay';
import type { Day, DayPlan, ItineraryActivity } from './queries';
import type { DayBookingEntry, Entry } from './timeline';

/** Google Maps in a phone's browser takes fewer stops. An iPad calls itself a Mac with touch. */
const maxStopsHere = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    ? MAX_STOPS_PHONE_BROWSER
    : MAX_STOPS;

type RouteDay = Pick<Day, 'date' | 'stay' | 'nextStay' | 'bookingEntries'>;
const stayOf = (stay?: Day['stay']) => stay && { ...stay, ...bookedPoint(stay.booking) };

/** In the small hours of today: the way to where the night before, that of `day`, is slept. */
export const homeOfNight = (
  day: RouteDay | undefined,
  /** The trip's, in order. */
  days: readonly RouteDay[],
  now: string,
  rows: readonly { state: AgendaState }[],
  destination: string,
) =>
  wayHome(
    day && dayFlight(day, days) !== 'LEAVES' ? stayOf(day.nextStay ?? day.stay) : null,
    now,
    rows.map((r) => r.state),
    destination,
  );

/** The order the day plan lists them in: its stops, each after the bookings that start by then. */
function inPlanOrder(entries: Entry<DayBookingEntry>[], planned: DayPlan['stops']) {
  const bookings = entries.filter((e) => e.kind === 'booking');
  const plans = new Map(
    entries.flatMap((e) => (e.kind === 'activity' ? [[e.id, e] as const] : [])),
  );
  const ordered = planned.flatMap((s) => {
    const stop = plans.get(s.activity.id);
    plans.delete(s.activity.id);
    const later = bookings.findIndex((b) => !b.time || b.time > s.start);
    return [...bookings.splice(0, later < 0 ? bookings.length : later), ...(stop ? [stop] : [])];
  });
  // a plan added since the day plan loaded
  return [...ordered, ...bookings, ...plans.values()];
}

/**
 * The way through a day for the viewer: the rows it shows, minus what's over and what they're out
 * of (`out` names those). On today it starts from where they are. Null for a day gone by.
 */
export function routeOfDay({
  rows,
  day,
  days,
  isToday = false,
  isPast = false,
  nowTime,
  planned,
  byId,
  outIds,
  getAround,
  destination,
}: {
  /** The day's rows, My plans' hidden ones already gone (`dayRows`). */
  rows: readonly { entry: Entry<DayBookingEntry>; state: AgendaState }[];
  day?: RouteDay;
  /** The trip's, in order: whether the day's flights come or go. */
  days: readonly RouteDay[];
  isToday?: boolean;
  isPast?: boolean;
  /** "HH:MM" in the trip's zone. */
  nowTime: string;
  /** In the day plan: its stops, whose order the route follows. */
  planned?: DayPlan['stops'];
  byId: ReadonlyMap<string, ItineraryActivity>;
  outIds: ReadonlySet<string>;
  getAround?: string;
  /** The trip's, where typed locations are. */
  destination: string;
}): { route: DayRoute; out: string[] } | null {
  if (!day || isPast) return null;
  const date = day.date.slice(0, 10);
  const stops: (RoutePoint | Ride)[] = [];
  const out: string[] = [];
  const toGo = stillToGo(
    rows.map(({ entry: e, state }) => ({
      state,
      out: e.kind === 'activity' && outIds.has(e.id),
      part: e.part,
    })),
  );
  // the day plan's own rows have no way to it
  const next = planned ? undefined : rows.find((r) => r.state === 'next')?.entry;
  const left = rows.filter((_, i) => toGo[i]).map((r) => r.entry);
  for (const e of planned ? inPlanOrder(left, planned) : left) {
    if (e.kind === 'booking') {
      // a car's return may be somewhere else than the desk the booking names
      if (e.entry.kind === 'DROP_OFF') continue;
      const { booking, segment: leg } = e.entry;
      const title = leg?.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : booking.title;
      stops.push(
        atTime(
          bookingStop(
            { ...booking, title },
            !!leg,
            departure(booking.type, leg),
            arrival(booking.type, leg),
          ),
          e.time,
          e === next,
        ),
      );
      continue;
    }
    const a = byId.get(e.id);
    if (!a) continue;
    const { booking } = a;
    const leg = booking && legAt(booking.segments, date);
    // a plan that stands for a flight leaves when the flight does
    const time = e.time ?? localTime(leg?.departLocal);
    if (isToday && leg && !e.time && time && time <= nowTime) continue;
    const stop = planStop(
      a,
      booking && departure(booking.type, leg),
      booking && arrival(booking.type, leg),
    );
    if (outIds.has(a.id)) {
      if (!('ride' in stop)) out.push(a.title);
    } else stops.push(atTime(stop, time, e === next));
  }
  const { stay, nextStay } = day;
  // a free day has no way back either, until the evening
  const evening = isToday && nowTime >= PART_OF_DAY.EVENING.sort;
  if (!rows.length && !stay?.isCheckIn && !nextStay && !evening) return null;
  const route = dayRoute({
    stops,
    stay: stayOf(stay),
    nextStay: stayOf(nextStay),
    flight: dayFlight(day, days),
    fromHere: isToday,
    getAround,
    destination,
    maxStops: maxStopsHere(),
  });
  return route && { route, out };
}
