import {
  atTime,
  bookedPoint,
  bookingStop,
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
import type { AgendaState } from '../../lib/bookings';
import type { Day, ItineraryActivity } from './queries';
import type { DayBookingEntry, Entry } from './timeline';

/** Google Maps in a phone's browser takes fewer stops. An iPad calls itself a Mac with touch. */
const maxStopsHere = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    ? MAX_STOPS_PHONE_BROWSER
    : MAX_STOPS;

const stayOf = (day?: Pick<Day, 'stay'>) =>
  day?.stay && { ...day.stay, ...bookedPoint(day.stay.booking) };

/** In the small hours of today: the way to where the night before is slept. */
export const homeOfNight = (
  before: Pick<Day, 'stay'> | undefined,
  now: string,
  rows: readonly { state: AgendaState }[],
  destination: string,
) =>
  wayHome(
    stayOf(before),
    now,
    rows.map((r) => r.state),
    destination,
  );

/**
 * The way through a day for the viewer: the rows it shows, minus what's over and what they're out
 * of (`out` names those). On today it starts from where they are. Null for a day gone by.
 */
export function routeOfDay({
  rows,
  day,
  isToday = false,
  isPast = false,
  byId,
  outIds,
  getAround,
  destination,
}: {
  /** The day's rows, My plans' hidden ones already gone (`dayRows`). */
  rows: readonly { entry: Entry<DayBookingEntry>; state: AgendaState }[];
  day?: Pick<Day, 'stay'>;
  isToday?: boolean;
  isPast?: boolean;
  byId: ReadonlyMap<string, ItineraryActivity>;
  outIds: ReadonlySet<string>;
  getAround?: string;
  /** The trip's, where typed locations are. */
  destination: string;
}): { route: DayRoute; out: string[] } | null {
  if (!day || isPast) return null;
  const stops: (RoutePoint | Ride)[] = [];
  const out: string[] = [];
  const toGo = stillToGo(
    rows.map(({ entry: e, state }) => ({
      state,
      out: e.kind === 'activity' && outIds.has(e.id),
      part: e.part,
    })),
  );
  for (const [i, { entry: e }] of rows.entries()) {
    if (!toGo[i]) continue;
    if (e.kind === 'booking') {
      // a car's return may be somewhere else than the desk the booking names
      if (e.entry.kind === 'DROP_OFF') continue;
      const { booking, segment: leg } = e.entry;
      const title = leg?.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : booking.title;
      stops.push(atTime(bookingStop({ ...booking, title }, !!leg), e.time));
      continue;
    }
    const a = byId.get(e.id);
    if (!a) continue;
    const stop = planStop(a);
    if (outIds.has(a.id)) {
      if (!('ride' in stop)) out.push(a.title);
    } else stops.push(atTime(stop, e.time));
  }
  const { stay } = day;
  // a day with nothing on it has no way back either
  if (!rows.length && !stay?.isCheckIn) return null;
  const route = dayRoute({
    stops,
    stay: stayOf(day),
    fromHere: isToday,
    getAround,
    destination,
    maxStops: maxStopsHere(),
  });
  return route && { route, out };
}
