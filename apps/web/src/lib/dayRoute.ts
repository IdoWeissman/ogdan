/**
 * A day's stops as one Google Maps route (rules §2 · 03 Directions for the day), shared with the
 * phone app. Maps URLs: https://developers.google.com/maps/documentation/urls/get-started
 */

import type { AgendaState } from './bookings';

export interface RoutePlace {
  lat: number;
  lng: number;
  googlePlaceId?: string | null;
}

/** Somewhere on the route: its real place, else what somebody typed ("Bairro Alto"). */
export interface RoutePoint {
  title: string;
  place?: RoutePlace | null;
  text?: string | null;
}

type MapsMode = 'walking' | 'transit' | 'driving';

/** Stops Google Maps takes in one route, the last one included; fewer in a phone's browser. */
export const MAX_STOPS = 9;
export const MAX_STOPS_PHONE_BROWSER = 4;
/** Longer Maps links are refused. */
const MAX_URL = 2048;
/** As far as people walk without thinking of a bus, in a straight line (the planner's 20 minutes). */
const WALKABLE_METRES = 1230;

const LEG_MODE: Record<'WALK' | 'TRANSIT' | 'DRIVE', MapsMode> = {
  WALK: 'walking',
  TRANSIT: 'transit',
  DRIVE: 'driving',
};

const queryOf = (p: RoutePoint) =>
  p.place ? `${p.place.lat},${p.place.lng}` : (p.text?.trim() ?? '');

/**
 * `from` null: from where the phone is. The place ids make Google name the stops; the coordinates
 * still work alone.
 */
function mapsRoute(from: RoutePoint | null, to: readonly RoutePoint[], mode?: MapsMode): string {
  const last = to.at(-1)!;
  const between = to.slice(0, -1);
  const params: [string, string | null | undefined][] = [
    ['origin', from && queryOf(from)],
    ['origin_place_id', from?.place?.googlePlaceId],
    ['destination', queryOf(last)],
    ['destination_place_id', last.place?.googlePlaceId],
    ['waypoints', between.map((p) => queryOf(p).replaceAll('|', ' ')).join('|')],
    // matched by position, so it's all of them or none
    [
      'waypoint_place_ids',
      between.every((p) => p.place?.googlePlaceId)
        ? between.map((p) => p.place!.googlePlaceId).join('|')
        : null,
    ],
    ['travelmode', mode],
  ];
  const query = params.flatMap(([k, v]) => (v ? [`${k}=${encodeURIComponent(v)}`] : []));
  return `https://www.google.com/maps/dir/?api=1&${query.join('&')}`;
}

/** One travel row's own directions, the way the day plan says to go. */
export const legRoute = (from: RoutePlace, to: RoutePlace, mode: keyof typeof LEG_MODE) =>
  mapsRoute({ title: '', place: from }, [{ title: '', place: to }], LEG_MODE[mode]);

function metresBetween(a: RoutePlace, b: RoutePlace) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Every hop known, and none longer than people walk. */
const allWalkable = (points: readonly RoutePoint[]) =>
  points.every((p, i) => {
    const before = points[i - 1];
    return (
      p.place &&
      (i === 0 || (before?.place && metresBetween(before.place, p.place) <= WALKABLE_METRES))
    );
  });

/**
 * "Bairro Alto" means the one in the trip's city, and Google may know others. A whole address
 * ("Rua 1, Sintra") and one that names the city already stay as typed.
 */
function inDestination<P extends RoutePoint>(p: P, destination?: string | null): P {
  const text = p.text?.trim();
  const city = destination?.split(',')[0]?.trim();
  if (p.place || !text || !city || text.includes(',')) return p;
  if (text.toLowerCase().includes(city.toLowerCase())) return p;
  return { ...p, text: `${text}, ${destination}` };
}

/**
 * Which of today's rows are still to go to. Not one that's on now: the viewer is there, or its
 * card has the way (`out`: not when they said they aren't joining it). Nor one for a part of the day while a later one is on, which leads back.
 */
export function stillToGo(states: readonly AgendaState[], out: readonly boolean[] = []): boolean[] {
  const now = states.findLastIndex((s, i) => s === 'now' && !out[i]);
  return states.map((s, i) => s !== 'done' && s !== 'now' && !(s === 'during' && i < now));
}

/** After which of today's rows its route goes: the next one, else the last that is on. -1: before them all. */
export function routeAfter(states: readonly AgendaState[]): number {
  const next = states.indexOf('next');
  return next >= 0 ? next : Math.max(states.lastIndexOf('now'), states.lastIndexOf('during'));
}

export interface DayRoute {
  /** One link, or several when the day has more stops than Google Maps takes at once. */
  parts: {
    url: string;
    /** Null: from where the phone is. */
    from: string | null;
    to: string;
    /** Without where the group sleeps. */
    stops: number;
  }[];
  stops: number;
  /** The stay's name when the route starts there, and when it ends there. */
  fromStay: string | null;
  toStay: string | null;
  /** The titles of stops with neither a place nor a typed location. */
  withoutPlace: string[];
  /** Several stops too far apart to walk, and no car: Google has no public transport for that. */
  noTransit: boolean;
}

/**
 * The day's stops, in the order given, as Google Maps links. Null when there are fewer than two:
 * one stop has its own Directions. Today one is enough, and none leaves the way back to the stay;
 * a flight or a train still ahead ends the route before it.
 */
export function dayRoute({
  stops: all,
  stay,
  fromHere,
  getAround,
  destination,
  maxStops,
}: {
  /** Null for a ride (`planStop`, `bookingStop`). */
  stops: readonly (RoutePoint | null)[];
  /** Where the group sleeps that night; on a check-in day only the end, on a check-out day only the start. */
  stay?: (RoutePoint & { isCheckIn: boolean; isCheckOut: boolean }) | null;
  /** Today: from where the phone is, not from the stay. */
  fromHere: boolean;
  getAround?: string | null;
  /** The trip's ("Lisbon, Portugal"), where typed locations are looked for. */
  destination?: string | null;
  maxStops: number;
}): DayRoute | null {
  const ride = fromHere ? all.indexOf(null) : -1;
  const stops = (ride < 0 ? all : all.slice(0, ride)).filter((s) => s !== null);
  const known = stops.filter((s) => queryOf(s)).map((s) => inDestination(s, destination));
  const different = (list: readonly RoutePoint[]) =>
    list.filter((p, i) => i === 0 || queryOf(p) !== queryOf(list[i - 1]!));
  const visited = different(known);
  const home = stay && queryOf(stay) ? inDestination(stay, destination) : null;
  const start = home && !fromHere && !stay!.isCheckIn ? home : null;
  const end = home && !stay!.isCheckOut && ride < 0 ? home : null;
  // today, the way to a last stop is only worth a row with the way back after it
  const enough = visited.length >= 2 || (fromHere && end && (visited.length || !stops.length));
  if (!enough) return null;

  const points = different([...(start ? [start] : []), ...visited, ...(end ? [end] : [])]);
  const drives = getAround === 'DRIVE';
  const walkable = allWalkable(points);
  // how far the first stop is from here, nobody knows
  const mode = drives ? 'driving' : walkable && !fromHere ? 'walking' : undefined;

  let from = fromHere ? null : points[0]!;
  let rest = fromHere ? points : points.slice(1);
  const parts: DayRoute['parts'] = [];
  while (rest.length) {
    let n = Math.min(maxStops, rest.length);
    while (n > 1 && mapsRoute(from, rest.slice(0, n), mode).length > MAX_URL) n--;
    const to = rest[n - 1]!;
    const first = parts.length === 0 && from && from !== start ? [from] : [];
    parts.push({
      url: mapsRoute(from, rest.slice(0, n), mode),
      from: from?.title ?? null,
      to: to.title,
      stops: [...first, ...rest.slice(0, n)].filter((p) => p !== end).length,
    });
    from = to;
    rest = rest.slice(n);
  }
  return {
    parts,
    stops: visited.length,
    fromStay: start?.title ?? null,
    toStay: end?.title ?? null,
    withoutPlace: stops.filter((s) => !queryOf(s)).map((s) => s.title),
    noTransit: !drives && !walkable && points.length > (fromHere ? 1 : 2),
  };
}

interface RouteBooking {
  type: string;
  location?: string | null;
  address?: string | null;
  place?: RoutePlace | null;
}

/** A plan as a stop, at its booking's place when it has none; null when it stands for a ride. */
export function planStop(plan: {
  title: string;
  location?: string | null;
  place?: RoutePlace | null;
  booking?: (RouteBooking & { segments: readonly unknown[] }) | null;
}): RoutePoint | null {
  const { title, location, place, booking } = plan;
  const booked = booking && bookingStop({ ...booking, title }, booking.segments.length > 0);
  if (booking && !booked) return null;
  return {
    title,
    place: place ?? booked?.place,
    text: location?.trim() || booked?.text,
  };
}

/** Where a booking is. */
export const bookedPoint = (b: Omit<RouteBooking, 'type'> & { title: string }): RoutePoint => ({
  title: b.title,
  place: b.place,
  text: [b.location, b.address].filter(Boolean).join(', '),
});

/** A booking as a stop; null for a flight or a train ride, which goes from one place to another. */
export function bookingStop(
  b: RouteBooking & { title: string },
  hasLeg: boolean,
): RoutePoint | null {
  if (hasLeg || b.type === 'FLIGHT') return null;
  return bookedPoint(b);
}
