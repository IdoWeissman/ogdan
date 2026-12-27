/**
 * A day's stops as one Google Maps route (rules §2 · 03 Directions for the day), shared with the
 * phone app. Maps URLs: https://developers.google.com/maps/documentation/urls/get-started
 */

import type { AgendaState } from './bookings';
import type { PartOfDay } from './partOfDay';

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
  /** `text` already says enough to find it: a flight often leaves from another country. */
  exact?: boolean;
}

type MapsMode = 'walking' | 'transit' | 'driving';

/** Stops Google Maps takes in one route, the last one included; fewer in a phone's browser. */
export const MAX_STOPS = 9;
export const MAX_STOPS_PHONE_BROWSER = 4;
/** Longer Maps links are refused. */
const MAX_URL = 2048;
/** As far as people walk without thinking of a bus, in a straight line (the planner's 20 minutes). */
const WALKABLE_METRES = 1230;
/** Farther than this nobody walks, in a straight line; up to it, how to go is left to Google. */
const FAR_METRES = 2500;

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
  points.every((p) => p.place) && longestHop(points) <= WALKABLE_METRES;

/**
 * The longest hop there surely is: between two known places with typed ones on the way, at least one
 * hop is as long as an equal share.
 */
function longestHop(points: readonly RoutePoint[]): number {
  let longest = 0;
  let last = -1;
  points.forEach(({ place }, i) => {
    if (!place) return;
    if (last >= 0)
      longest = Math.max(longest, metresBetween(points[last]!.place!, place) / (i - last));
    last = i;
  });
  return longest;
}

/**
 * A typed place, looked for in the trip's country ("Bairro Alto, Portugal"): a day trip's town is
 * often not in the trip's city. A whole address and one that names the country stay as typed.
 */
export function typedPlace(typed: string, destination?: string | null): string {
  const text = typed.trim();
  // "Lisbon, Portugal": one word may be a city or a country, so alone it adds nothing.
  const named = (destination ?? '').split(',').map((s) => s.trim());
  const country = named.length > 1 ? named.at(-1) : undefined;
  if (!text || !country || text.includes(',')) return text;
  const words = (s: string) =>
    ` ${s
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .join(' ')} `;
  if (words(text).includes(words(country))) return text;
  // a state says more than its country: "Austin, TX, USA"
  const state = named.length > 2 && /^[A-Z]{2}$/.test(named.at(-2)!) ? `${named.at(-2)}, ` : '';
  return `${text}, ${state}${country}`;
}

/**
 * Which of today's rows are still to go to. Not one that's on now: the viewer is there, or its
 * card has the way (`out`: not when they said they aren't joining it). Nor a plan for a part of
 * the day while a later one is on, or an evening one after a later one is over: both lead back.
 */
export function stillToGo(
  rows: readonly { state: AgendaState; out?: boolean; part?: PartOfDay | null }[],
): boolean[] {
  const last = (state: AgendaState) => rows.findLastIndex((r) => r.state === state && !r.out);
  const now = last('now');
  const done = last('done');
  return rows.map(({ state, part }, i) => {
    if (state === 'done' || state === 'now') return false;
    return state !== 'during' || (i > now && (part !== 'EVENING' || i > done));
  });
}

/** After which of today's rows its route goes: the next one, else the last that is on. -1: before them all. */
export function routeAfter(states: readonly AgendaState[]): number {
  const next = states.indexOf('next');
  return next >= 0 ? next : Math.max(states.lastIndexOf('now'), states.lastIndexOf('during'));
}

/** A flight or a train, by what it's called. No route goes through one, only to where it leaves. */
export interface Ride {
  ride: string;
  /** The airport or the station it leaves from and the one it comes to, when they're known. */
  from?: RoutePoint | null;
  to?: RoutePoint | null;
  time?: string | null;
  /** It's what's next today, so its own card has the way there. */
  next?: boolean;
}
const isRide = (s: RoutePoint | Ride): s is Ride => 'ride' in s;

/** A row as a stop, its ride with the time it leaves ("17:40 LIS → TLV"). */
export const atTime = (
  stop: RoutePoint | Ride,
  time?: string | null,
  next = false,
): RoutePoint | Ride =>
  isRide(stop) ? { ...stop, ride: time ? `${time} ${stop.ride}` : stop.ride, time, next } : stop;

/** Where the group sleeps that night; on a check-in day only the end, on a check-out day only the start. */
export type RouteStay = RoutePoint & { isCheckIn: boolean; isCheckOut: boolean };

interface FlightDay {
  date: string;
  stay?: { isCheckIn: boolean } | null;
  nextStay?: object | null;
  /** In time order. */
  bookingEntries: readonly {
    booking: { type: string };
    segment?: { fromCode?: string | null; toCode?: string | null } | null;
  }[];
}

/**
 * What a day's flights do on a day whose stay says neither check-in nor check-out: bring the group
 * to it (an early landing, booked from the night before), take it away for good, or belong to
 * someone who joins later. Null for the rest, and when nobody can tell: a day trip, a side trip.
 */
export type DayFlight = 'ARRIVES' | 'LEAVES' | 'JOINS' | null;

/** `days`: the trip's, in order. A train is more often a day trip, with the way back not booked. */
export function dayFlight(day: FlightDay, days: readonly FlightDay[]): DayFlight {
  const flights = (list: readonly FlightDay[]) =>
    list.flatMap((d) => d.bookingEntries.filter((e) => e.booking.type === 'FLIGHT'));
  const own = flights([day]);
  if (!own.length || day.stay?.isCheckIn || day.nextStay) return null;
  const from = own[0]!.segment?.fromCode;
  const to = own.at(-1)!.segment?.toCode;
  if (to && own.some((e) => e.segment?.fromCode === to)) return null;
  const earlier = flights(days.filter((d) => d.date < day.date));
  const later = flights(days.filter((d) => d.date > day.date));
  if (!earlier.length) {
    if (from && later.some((e) => e.segment?.toCode === from)) return 'ARRIVES';
    if (!later.length && days.length > 1 && day.date === days[0]!.date) return 'ARRIVES';
  } else if (from && earlier[0]!.segment?.fromCode === from) return 'JOINS';
  const last = day.date === days.at(-1)?.date;
  return !later.length && (earlier.length > 0 || last) ? 'LEAVES' : null;
}

/** How a route goes, when that's worth saying: a trip that drives knows it does. */
export type RouteWay = 'CAR' | 'FOOT';

export interface DayRoute {
  /** One link, or several: more stops than Google Maps takes at once, or a ride in between. */
  parts: {
    url: string;
    /** Where it starts, when that isn't where the part before ended. */
    from: string | null;
    to: string;
    /** What `to` is: one of the day's stops, where the group sleeps, or where a ride leaves. */
    ends: 'STOP' | 'STAY' | 'RIDE';
    /** The day's stops on it, without the other two. */
    stops: number;
    way: RouteWay | null;
  }[];
  stops: number;
  /** Where it starts, when that isn't from here: the stay, or where the ride there arrives. */
  from: string | null;
  /** The stay's name when the route ends there. */
  toStay: string | null;
  /** It starts and ends at the same stay. */
  back: boolean;
  /** The airport or the station it ends at, for the ride in `rides.until`. */
  toRide: string | null;
  /** The titles of stops with neither a place nor a typed location. */
  withoutPlace: string[];
  /** The titles of stops on their own between rides: one stop is no route. */
  alone: string[];
  /** The rides it starts after, stops before, and leaves out between its parts. */
  rides: { after: string | null; until: string | null; between: string[] };
  /** How all of it goes; null when its parts differ, or it's left to Google. */
  way: RouteWay | null;
  /** Several stops, not all a walk, on a trip that doesn't drive: Google has no bus or train for them. */
  noTransit: boolean;
}

/**
 * The day's stops, in the order given, as Google Maps links. Null when there are fewer than two:
 * one stop has its own Directions. A ride is enough without any: the way to where it leaves, and on
 * the day the group comes to a stay, the way there from where it arrives. Today it goes as far as
 * the first ride, one stop is enough when something comes after it, and none leaves the way back.
 */
export function dayRoute({
  stops,
  stay,
  nextStay,
  flight,
  fromHere,
  getAround,
  destination,
  maxStops,
}: {
  stops: readonly (RoutePoint | Ride)[];
  stay?: RouteStay | null;
  /** The stay the group moves to that day, from `stay`: the route ends there. */
  nextStay?: RouteStay | null;
  /** What the day's flights do (`dayFlight`). */
  flight?: DayFlight;
  /** Today: from where the phone is, not from the stay. */
  fromHere: boolean;
  getAround?: string | null;
  /** The trip's ("Lisbon, Portugal"), for typed locations. */
  destination?: string | null;
  maxStops: number;
}): DayRoute | null {
  const located = <P extends RoutePoint>(p: P): P =>
    p.place || !p.text || p.exact ? p : { ...p, text: typedPlace(p.text, destination) };
  const different = (list: readonly RoutePoint[]) =>
    list.filter((p, i) => i === 0 || queryOf(p) !== queryOf(list[i - 1]!));

  // the day between its rides; today, only what comes before the first
  const rides: Ride[] = [];
  const stretches: RoutePoint[][] = [[]];
  const arriving = !!stay?.isCheckIn || flight === 'ARRIVES';
  // whatever the time of the ride there, an arrival day begins with it; on another day that moves,
  // nobody knows which stops come before it, and today whether it has left
  const early = (s: RoutePoint | Ride) => (arriving || !!nextStay) && isRide(s) && !s.time;
  if (nextStay && !arriving && !fromHere && stops.some(early)) return null;
  const inOrder = [...(fromHere ? [] : stops.filter(early)), ...stops.filter((s) => !early(s))];
  for (const s of inOrder) {
    if (!isRide(s)) stretches.at(-1)!.push(s);
    else {
      rides.push(s);
      if (fromHere) break;
      stretches.push([]);
    }
  }
  const alone: string[] = [];
  const cut = fromHere && rides.length > 0;

  const known = (s?: RouteStay | null) => (s && queryOf(s) ? located(s) : null);
  const start = !fromHere && !arriving ? known(stay) : null;
  const sleeps = nextStay ?? (stay?.isCheckOut ? null : stay);
  const end = cut || flight === 'LEAVES' ? null : known(sleeps);
  const comesToStay = !!end && (arriving || !!nextStay);
  const isEnd = (p?: RoutePoint | null) => !!p && !!end && queryOf(p) === queryOf(end);
  // checking in is no stop
  const counts = (p: RoutePoint) => !(comesToStay && isEnd(p));
  const drives = getAround === 'DRIVE';
  const kept = stretches.flatMap((stretch, at) => {
    const arrives =
      comesToStay && !fromHere && at > 0 && at === rides.length
        ? (rides[at - 1]!.to ?? null)
        : null;
    const begins = start && at === 0 ? [start] : arrives ? [arrives] : [];
    const placed = stretch.filter((s) => queryOf(s)).map(located);
    // breakfast where the group sleeps is no stop
    const visited = different([...begins, ...placed]).filter((p) => p !== begins[0]);
    // its own card has the way when it's next, and a flight someone joins on is not the group's
    const alsoAlone = !rides[at]?.next && flight !== 'JOINS';
    const ride = visited.length || alsoAlone ? rides[at]?.from : null;
    const last = visited.at(-1);
    const leaves =
      ride && queryOf(ride) && !(last && queryOf(ride) === queryOf(last)) ? ride : null;
    const points = different([
      ...begins,
      ...visited,
      ...(leaves ? [leaves] : []),
      ...(end && at === stretches.length - 1 ? [end] : []),
    ]);
    const legs = points.length - (fromHere ? 0 : 1);
    if (legs < 1 || (!fromHere && !visited.length && !leaves && !arrives)) {
      alone.push(...visited.filter(counts).map((s) => s.title));
      return [];
    }
    // how far the airport or the station is, nobody knows either
    const walkable = allWalkable(points.filter((p) => p !== leaves && p !== arrives));
    const byCar = !drives && legs > 1 && longestHop(points) > FAR_METRES;
    // how far the first stop is from here, nobody knows
    const walks = walkable && !fromHere && !leaves && !arrives;
    const mode: MapsMode | undefined = drives || byCar ? 'driving' : walks ? 'walking' : undefined;
    const way: RouteWay | null = byCar ? 'CAR' : walks && !drives ? 'FOOT' : null;
    const noTransit = !drives && !walkable && legs > 1;
    return [{ at, points, visited: visited.filter(counts), leaves, arrives, mode, way, noTransit }];
  });
  const visited = kept.flatMap((k) => k.visited);
  const enough = visited.length > 1 || kept.some((k) => k.leaves || k.arrives);
  if (!kept.length || (!enough && !(fromHere && (end || cut)))) return null;

  const parts: DayRoute['parts'] = [];
  for (const { points, leaves, mode, way } of kept) {
    let from = fromHere ? null : points[0]!;
    let rest = fromHere ? points : points.slice(1);
    let first = true;
    while (rest.length) {
      let n = Math.min(maxStops, rest.length);
      while (n > 1 && mapsRoute(from, rest.slice(0, n), mode).length > MAX_URL) n--;
      const to = rest[n - 1]!;
      const covers = [...(first && from ? [from] : []), ...rest.slice(0, n)];
      parts.push({
        url: mapsRoute(from, rest.slice(0, n), mode),
        from: first && parts.length ? from!.title : null,
        to: to.title,
        ends: to === leaves ? 'RIDE' : isEnd(to) ? 'STAY' : 'STOP',
        stops: covers.filter((p) => visited.includes(p)).length,
        way,
      });
      from = to;
      rest = rest.slice(n);
      first = false;
    }
  }
  const [firstAt, lastAt] = [kept[0]!.at, kept.at(-1)!.at];
  const first = kept[0]!.points[0]!;
  const fromStay = !fromHere && (first === start || (comesToStay && isEnd(first)));
  const from = fromStay || (!fromHere && kept[0]!.arrives) ? first : null;
  const to = lastAt === stretches.length - 1 ? end : null;
  return {
    parts,
    stops: visited.length,
    from: from?.title ?? null,
    toStay: to?.title ?? null,
    back: fromStay && !!to && queryOf(first) === queryOf(to),
    toRide: kept.at(-1)!.leaves?.title ?? null,
    withoutPlace: stretches.flat().flatMap((s) => (queryOf(s) ? [] : [s.title])),
    alone,
    rides: {
      after: rides[firstAt - 1]?.ride ?? null,
      until: rides[lastAt]?.ride ?? null,
      between: rides.slice(firstAt, lastAt).map((r) => r.ride),
    },
    way: kept.every((k) => k.way === kept[0]!.way) ? kept[0]!.way : null,
    noTransit: kept.some((k) => k.noTransit),
  };
}

/** People still out after midnight are on their way to last night's stay, not to today's plans. */
const NIGHT_ENDS = '05:00';

/** The way to last night's stay, in the small hours of today, until something today has started. */
export function wayHome(
  lastNight: RouteStay | null | undefined,
  now: string,
  states: readonly AgendaState[],
  destination: string,
): DayRoute | null {
  if (!lastNight || lastNight.isCheckOut || !now || now >= NIGHT_ENDS) return null;
  if (states.some((s) => s === 'done' || s === 'now')) return null;
  return dayRoute({ stops: [], stay: lastNight, fromHere: true, destination, maxStops: 1 });
}

interface RouteBooking {
  type: string;
  location?: string | null;
  address?: string | null;
  place?: RoutePlace | null;
}

export interface PlanLike {
  title: string;
  location?: string | null;
  place?: RoutePlace | null;
  booking?: (RouteBooking & { segments: readonly unknown[] }) | null;
}

/** A plan as a stop, at its booking's place when it has none; the ride it stands for, when it does. */
export function planStop(
  plan: PlanLike,
  leaves?: RoutePoint | null,
  arrives?: RoutePoint | null,
): RoutePoint | Ride {
  const { title, location, place, booking } = plan;
  const booked =
    booking && bookingStop({ ...booking, title }, booking.segments.length > 0, leaves, arrives);
  if (booked && isRide(booked)) return booked;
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

/** A booking as a stop; a flight or a train goes from one place to another, so it's a ride. */
export function bookingStop(
  b: RouteBooking & { title: string },
  hasLeg: boolean,
  /** Where its ride leaves (`departure`) and where it comes to (`arrival`). */
  leaves?: RoutePoint | null,
  arrives?: RoutePoint | null,
): RoutePoint | Ride {
  if (hasLeg || b.type === 'FLIGHT') return { ride: b.title, from: leaves, to: arrives };
  return bookedPoint(b);
}
