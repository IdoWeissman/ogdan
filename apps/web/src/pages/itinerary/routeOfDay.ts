import {
  bookedPoint,
  bookingStop,
  dayRoute,
  MAX_STOPS,
  MAX_STOPS_PHONE_BROWSER,
  planStop,
  stillToGo,
  type DayRoute,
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
  const stops: (RoutePoint | null)[] = [];
  const out: string[] = [];
  const toGo = stillToGo(
    rows.map((r) => r.state),
    rows.map((r) => r.entry.kind === 'activity' && outIds.has(r.entry.id)),
  );
  for (const [i, { entry: e }] of rows.entries()) {
    if (!toGo[i]) continue;
    if (e.kind === 'booking') {
      // a car's return may be somewhere else than the desk the booking names
      if (e.entry.kind === 'DROP_OFF') continue;
      stops.push(bookingStop(e.entry.booking, !!e.entry.segment));
      continue;
    }
    const a = byId.get(e.id);
    if (!a) continue;
    const stop = planStop(a);
    if (outIds.has(a.id)) {
      if (stop) out.push(a.title);
    } else stops.push(stop);
  }
  const { stay } = day;
  // a day with nothing on it has no way back either
  if (!rows.length && !stay?.isCheckIn) return null;
  const route = dayRoute({
    stops,
    stay: stay && { ...stay, ...bookedPoint(stay.booking) },
    fromHere: isToday,
    getAround,
    destination,
    maxStops: maxStopsHere(),
  });
  return route && { route, out };
}
