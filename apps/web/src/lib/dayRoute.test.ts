import { describe, expect, it } from 'vitest';
import {
  atTime,
  bookingStop,
  dayFlight,
  dayRoute,
  legRoute,
  MAX_STOPS,
  planStop,
  routeAfter,
  stillToGo,
  typedPlace,
  wayHome,
  type RoutePoint,
} from './dayRoute';
import { dayRouteText } from './dayRouteText';
import { messagesFor } from './i18n/messages';

const at = (id: string, lat: number, lng = -9.13): RoutePoint => ({
  title: id,
  place: { lat, lng, googlePlaceId: id },
});
const typed = (text: string): RoutePoint => ({ title: text, text });
const stay = { isCheckIn: false, isCheckOut: false, title: 'Home', place: at('home', 38.71).place };
const q = (url: string) => Object.fromEntries(new URL(url).searchParams);
const base = { stay, fromHere: false, getAround: 'WALK_TRANSIT', maxStops: MAX_STOPS };

describe('dayRoute', () => {
  it('goes from the stay through the stops in order and back', () => {
    const r = dayRoute({ ...base, stops: [at('a', 38.711), at('b', 38.712)] })!;
    expect(r.stops).toBe(2);
    expect(r.parts).toHaveLength(1);
    expect(q(r.parts[0]!.url)).toEqual({
      api: '1',
      origin: '38.71,-9.13',
      origin_place_id: 'home',
      waypoints: '38.711,-9.13|38.712,-9.13',
      waypoint_place_ids: 'a|b',
      destination: '38.71,-9.13',
      destination_place_id: 'home',
      travelmode: 'walking',
    });
  });

  it('starts from the phone today', () => {
    const r = dayRoute({ ...base, fromHere: true, stops: [at('a', 38.711), at('b', 38.712)] })!;
    expect(q(r.parts[0]!.url)).not.toHaveProperty('origin');
    expect(q(r.parts[0]!.url).destination_place_id).toBe('home');
    // the way to the first stop may be long
    expect(q(r.parts[0]!.url)).not.toHaveProperty('travelmode');
  });

  it('does not start at a stay before check-in, or return to one after check-out', () => {
    const stops = [at('a', 38.711), at('b', 38.712)];
    const arriving = dayRoute({ ...base, stay: { ...stay, isCheckIn: true }, stops })!;
    expect(q(arriving.parts[0]!.url)).toMatchObject({
      origin_place_id: 'a',
      waypoint_place_ids: 'b',
      destination_place_id: 'home',
    });
    const leaving = dayRoute({ ...base, stay: { ...stay, isCheckOut: true }, stops })!;
    expect(q(leaving.parts[0]!.url)).toMatchObject({
      origin_place_id: 'home',
      waypoint_place_ids: 'a',
      destination_place_id: 'b',
    });
  });

  it('uses typed locations, says what it left out, and never misaligns place ids', () => {
    const r = dayRoute({
      ...base,
      stops: [at('a', 38.711), typed('Belém → Cascais'), typed(' '), at('b', 38.712)],
    })!;
    expect(r).toMatchObject({ stops: 3, withoutPlace: [' '] });
    expect(q(r.parts[0]!.url).waypoints).toBe('38.711,-9.13|Belém → Cascais|38.712,-9.13');
    expect(q(r.parts[0]!.url)).not.toHaveProperty('waypoint_place_ids');
    // how far a typed place is, nobody knows: Google decides, but it has no bus for several stops
    expect(q(r.parts[0]!.url)).not.toHaveProperty('travelmode');
    expect(r).toMatchObject({ way: null, noTransit: true });
  });

  it('counts the same place twice in a row once, and needs two stops', () => {
    expect(dayRoute({ ...base, stops: [typed('Sintra'), typed('Sintra')] })).toBeNull();
    expect(dayRoute({ ...base, stops: [at('a', 38.711)] })).toBeNull();
  });

  it('splits a day with more stops than Maps takes; each part starts where the last ended', () => {
    const stops = [1, 2, 3, 4, 5].map((n) => at(`s${n}`, 38.71 + n / 1000));
    const { parts } = dayRoute({ ...base, maxStops: 4, stops })!;
    expect(parts.map((p) => [p.from, p.to, p.stops])).toEqual([
      [null, 's4', 4],
      [null, 'Home', 1],
    ]);
    expect(q(parts[0]!.url).waypoint_place_ids).toBe('s1|s2|s3');
    expect(q(parts[1]!.url)).toMatchObject({ origin_place_id: 's4', waypoint_place_ids: 's5' });
  });

  it("looks for typed locations in the trip's country, not its city", () => {
    const lisbon = 'Lisbon, Portugal';
    expect(['Sintra', 'Rua 1, Sintra', 'Porto Portugal'].map((x) => typedPlace(x, lisbon))).toEqual(
      ['Sintra, Portugal', 'Rua 1, Sintra', 'Porto Portugal'],
    );
    expect(typedPlace('Zilker Park', 'Austin, TX, USA')).toBe('Zilker Park, TX, USA');
    expect(typedPlace('Colosseum', 'Rome, Florence, Italy')).toBe('Colosseum, Italy');
    expect(typedPlace('Morning market', 'Portland, OR')).toBe('Morning market, OR');
    expect(typedPlace('Shibuya', 'Japan')).toBe('Shibuya');
    const stops = ['Sintra', 'Belém'].map(typed);
    const url = dayRoute({ ...base, destination: lisbon, stops })!.parts[0]!.url;
    expect(q(url).waypoints).toBe('Sintra, Portugal|Belém, Portugal');
  });

  it('uses the typed address of a stay without a place', () => {
    const typedStay = { ...stay, place: null, text: 'Rua do Largo 3, Lisbon' };
    const url = dayRoute({ ...base, stay: typedStay, stops: [typed('a'), typed('b')] })!.parts[0]!
      .url;
    expect(q(url)).toMatchObject({ origin: typedStay.text, destination: typedStay.text });
  });

  it('today, keeps the last stop and then the way back to the stay', () => {
    const today = { ...base, fromHere: true };
    const last = dayRoute({ ...today, stops: [at('a', 38.711)] })!;
    expect(q(last.parts[0]!.url)).toMatchObject({
      waypoint_place_ids: 'a',
      destination_place_id: 'home',
    });
    const back = dayRoute({ ...today, stops: [] })!;
    expect(q(back.parts[0]!.url)).toEqual({
      api: '1',
      destination: '38.71,-9.13',
      destination_place_id: 'home',
    });
    expect(back.noTransit).toBe(false);
    // nowhere to go back to
    expect(dayRoute({ ...today, stay: null, stops: [at('a', 38.711)] })).toBeNull();
    expect(dayRoute({ ...today, stay: { ...stay, isCheckOut: true }, stops: [] })).toBeNull();
  });

  it('today, keeps the way back when what is left has no place', () => {
    const r = dayRoute({ ...base, fromHere: true, stops: [{ title: 'Pack' }] })!;
    expect(r).toMatchObject({ stops: 0, toStay: 'Home', withoutPlace: ['Pack'] });
  });

  const [a, b, c] = [at('a', 38.711), at('b', 38.712), at('c', 38.79)];
  const ride = { ride: '17:40 LIS → TLV' };

  it('today, goes as far as a ride still ahead, and never on to the stay past it', () => {
    const today = { ...base, fromHere: true };
    expect(dayRoute({ ...today, stops: [ride] })).toBeNull();
    expect(dayRoute({ ...today, stops: [ride, c] })).toBeNull();
    const r = dayRoute({ ...today, stops: [a, ride, c] })!;
    expect(r).toMatchObject({ stops: 1, toStay: null });
    expect(r.rides).toEqual({ after: null, until: ride.ride, between: [] });
    expect(q(r.parts[0]!.url).destination_place_id).toBe('a');
  });

  it('on a coming day, goes around a ride: one part before it and one after', () => {
    const r = dayRoute({ ...base, stops: [a, ride, b] })!;
    expect(r).toMatchObject({ stops: 2, from: 'Home', toStay: 'Home' });
    expect(r.rides).toEqual({ after: null, until: null, between: [ride.ride] });
    expect(r.parts.map((p) => [p.from, p.to])).toEqual([
      [null, 'a'],
      ['b', 'Home'],
    ]);
    const between = dayRoute({ ...base, stops: [a, ride, c, ride, b] })!;
    expect(between).toMatchObject({ alone: ['c'], stops: 2 });
    const arriving = { ...base, stay: { ...stay, isCheckIn: true } };
    expect(dayRoute({ ...arriving, stops: [ride, a, b] })).toMatchObject({
      rides: { after: ride.ride, until: null, between: [] },
      parts: [{ to: 'Home', stops: 2 }],
    });
    const leaving = { ...base, stay: { ...stay, isCheckOut: true } };
    expect(dayRoute({ ...leaving, stops: [a, b, ride] })!.rides.until).toBe(ride.ride);
    expect(dayRoute({ ...leaving, stops: [ride] })).toBeNull();
  });

  it('goes to where a ride leaves, as its own card does', () => {
    const from = { title: 'TLV airport', text: 'Tel Aviv TLV airport', exact: true };
    const trip = { ...base, destination: 'Lisbon, Portugal' };
    const today = dayRoute({ ...trip, fromHere: true, stops: [a, { ...ride, from }, c] })!;
    expect(today).toMatchObject({ stops: 1, toStay: null, toRide: 'TLV airport' });
    // not in the trip's country
    expect(q(today.parts[0]!.url)).toMatchObject({
      waypoint_place_ids: 'a',
      destination: 'Tel Aviv TLV airport',
    });
    expect(
      dayRoute({ ...trip, fromHere: true, stops: [{ ...ride, from, next: true }] }),
    ).toBeNull();
    // a stop alone between two rides has somewhere to go
    const between = dayRoute({ ...trip, stops: [a, ride, c, { ...ride, from }, b] })!;
    expect(between.alone).toEqual([]);
    expect(between.parts.map((p) => [p.to, p.ends])).toEqual([
      ['a', 'STOP'],
      ['TLV airport', 'RIDE'],
      ['Home', 'STAY'],
    ]);
  });

  it('does not count breakfast at the stay, and leaves an unknown last hop to Google', () => {
    const leaving = { ...base, stay: { ...stay, isCheckOut: true } };
    const station = { ...ride, from: { title: 'Station', text: 'Station' } };
    const breakfast = { ...stay, title: 'Breakfast' };
    expect(dayRoute({ ...leaving, stops: [breakfast, station] })).toMatchObject({
      stops: 0,
      toRide: 'Station',
    });
    expect(dayRoute({ ...leaving, stops: [breakfast, a] })).toBeNull();
    expect(dayRoute({ ...leaving, stops: [breakfast, a, b] })!.stops).toBe(2);
    const walk = dayRoute({ ...leaving, stops: [a, b, station] })!;
    expect([walk.way, q(walk.parts[0]!.url).travelmode]).toEqual([null, undefined]);
  });

  it('moves from one stay to the next', () => {
    const move = {
      ...base,
      stay: { ...stay, isCheckOut: true },
      nextStay: { ...stay, isCheckIn: true, title: 'Flat', place: at('flat', 38.72).place },
    };
    expect(q(dayRoute({ ...move, stops: [a, b] })!.parts[0]!.url)).toMatchObject({
      origin_place_id: 'home',
      destination_place_id: 'flat',
    });
    expect(dayRoute({ ...move, fromHere: true, stops: [] })).toMatchObject({ toStay: 'Flat' });
  });

  it('says how it goes, by part when they differ', () => {
    expect(dayRoute({ ...base, stops: [a, b] })!.way).toBe('FOOT');
    expect(dayRoute({ ...base, getAround: 'DRIVE', stops: [a, b] })!.way).toBeNull();
    const mixed = dayRoute({ ...base, stops: [a, b, ride, c, b] })!;
    expect([mixed.way, ...mixed.parts.map((p) => p.way)]).toEqual([null, 'FOOT', 'CAR']);
  });

  it('drives, and says so, when a route with several stops is too long to walk', () => {
    const far = dayRoute({ ...base, stops: [a, c] })!;
    expect(far).toMatchObject({ way: 'CAR', noTransit: true });
    expect(q(far.parts[0]!.url).travelmode).toBe('driving');
    expect(dayRoute({ ...base, stops: [a, b] })!.noTransit).toBe(false);
    // a typed stop doesn't hide a hop that is surely far
    expect(dayRoute({ ...base, stops: [a, typed('Cafe'), c] })!.way).toBe('CAR');
    // each of the two hops around a typed stop may be a short one
    const across = [a, typed('Cafe'), at('near', a.place!.lat + 0.03)];
    expect(dayRoute({ ...base, stay: null, stops: across })!.way).toBeNull();
    // a bit more than a walk: Google decides
    const bit = dayRoute({ ...base, stops: [a, at('bit', a.place!.lat + 0.015)] })!;
    expect(bit).toMatchObject({ way: null, noTransit: true });
    expect(q(bit.parts[0]!.url)).not.toHaveProperty('travelmode');
    // the trip's own way is no news
    expect(dayRoute({ ...base, getAround: 'DRIVE', stops: [a, c] })).toMatchObject({
      way: null,
      noTransit: false,
    });
  });

  it('splits when the link would be too long for Google Maps', () => {
    const stops = [1, 2, 3, 4].map((n) => typed(`${n} ${'רחוב '.repeat(20)}`));
    const { parts } = dayRoute({ ...base, stops })!;
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.url.length <= 2048)).toBe(true);
    expect(parts.at(-1)!.to).toBe('Home');
  });
});

it('opens one leg the way the day plan says to go', () => {
  const url = legRoute(at('a', 1).place!, at('b', 2).place!, 'TRANSIT');
  expect(q(url)).toMatchObject({
    origin_place_id: 'a',
    destination_place_id: 'b',
    travelmode: 'transit',
  });
});

it('a flight or a ride with legs is no stop', () => {
  const b = { title: 'x', type: 'EVENT', location: 'Bairro Alto', address: 'Rua 1' };
  expect(bookingStop(b, false)).toMatchObject({ text: 'Bairro Alto, Rua 1' });
  expect(atTime(bookingStop(b, true), '09:30')).toMatchObject({ ride: '09:30 x' });
  expect(bookingStop({ ...b, type: 'FLIGHT' }, false)).toEqual({ ride: 'x' });
});

it('a plan falls back to its booking, and one that stands for a ride is no stop', () => {
  const booking = { type: 'EVENT', location: 'Bairro Alto', segments: [], place: null };
  const plan = { title: 'Fado night', location: null, place: null, booking };
  expect(planStop(plan)).toMatchObject({ title: 'Fado night', text: 'Bairro Alto' });
  expect(planStop({ ...plan, location: 'Chiado' })).toMatchObject({ text: 'Chiado' });
  expect(planStop({ ...plan, booking: { ...booking, segments: [{}] } })).toEqual({
    ride: 'Fado night',
  });
  expect(planStop({ ...plan, booking: null })).toMatchObject({ text: undefined });
});

it('today, goes on from what is on now, never back to a plan before it', () => {
  const left = (...rows: Parameters<typeof stillToGo>[0]) => stillToGo(rows);
  const [done, during, now, next] = (['done', 'during', 'now', 'next'] as const).map((state) => ({
    state,
  }));
  // an evening plan, then a show that has started, then something later
  expect(left(done!, during!, now!, next!)).toEqual([false, false, false, true]);
  // they aren't at a plan they're out of
  expect(left(during!, { ...now!, out: true }, next!)).toEqual([true, false, true]);
  // nothing has started since: the plan for this part of the day is still to come
  expect(left(now!, during!, next!)).toEqual([false, true, true]);
  // after the show the evening plan is over too, but an afternoon has room after a tour
  expect(left({ ...during!, part: 'EVENING' }, done!)).toEqual([false, false]);
  expect(left({ ...during!, part: 'AFTERNOON' }, done!)).toEqual([true, false]);
});

it("in the small hours, leads to last night's stay until the day starts", () => {
  expect(wayHome(stay, '00:30', ['next', 'ahead'], '')).toMatchObject({ stops: 0, toStay: 'Home' });
  expect(wayHome(stay, '05:00', ['next'], '')).toBeNull();
  expect(wayHome(stay, '04:30', ['now'], '')).toBeNull();
  expect(wayHome({ ...stay, isCheckOut: true }, '00:30', [], '')).toBeNull();
  expect(wayHome(null, '00:30', [], '')).toBeNull();
});

it("knows what a day's flights do", () => {
  const fly = (fromCode?: string, toCode?: string, type = 'FLIGHT') => ({
    booking: { type },
    segment: fromCode ? { fromCode, toCode } : null,
  });
  type Fly = ReturnType<typeof fly>;
  // the trip's days, `n` the one asked about
  const what = (n: number, list: Fly[][], over: object = {}) => {
    const days = list.map((bookingEntries, i) => ({
      date: `2026-12-2${i}`,
      stay: { isCheckIn: false },
      nextStay: null,
      bookingEntries,
      ...(i === n && over),
    }));
    return dayFlight(days[n]!, days);
  };
  const [there, home] = [fly('TLV', 'LIS'), fly('LIS', 'TLV')];
  expect(what(1, [[there], [], [home]])).toBeNull();
  expect(what(2, [[there], [], [home]])).toBe('LEAVES');
  // the stay is booked from the night before an early landing
  expect(what(0, [[there], [], [home]])).toBe('ARRIVES');
  expect(what(1, [[], [there], [home]])).toBe('ARRIVES');
  expect(what(0, [[there], [], [home]], { stay: { isCheckIn: true } })).toBeNull();
  // someone joins, and someone else goes home before the rest
  expect(what(1, [[there], [there], [home]])).toBe('JOINS');
  expect(what(1, [[there], [home], [home]])).toBeNull();
  // connections, and codes nobody typed
  const via = [fly('LIS', 'FRA'), fly('FRA', 'TLV')];
  expect(what(1, [[there], via])).toBe('LEAVES');
  expect(what(1, [[there], [fly()]])).toBe('LEAVES');
  // only one flight: at the end it leaves, at the start it arrives, in between nobody knows
  expect(
    [0, 1, 2].map((n) =>
      what(
        n,
        [0, 1, 2].map((i) => (i === n ? [home] : [])),
      ),
    ),
  ).toEqual(['ARRIVES', null, 'LEAVES']);
  // back the same day, another way to move, and a train
  expect(what(1, [[there], [fly('LIS', 'OPO'), fly('OPO', 'LIS')]])).toBeNull();
  expect(what(1, [[there], [fly('LIS', 'OPO')]], { nextStay: {} })).toBeNull();
  expect(what(1, [[there], [fly('LIS', 'TLV', 'TRANSPORT')]])).toBeNull();
});

it('comes after the next plan, else after what is on', () => {
  expect(routeAfter(['during', 'next', 'ahead'])).toBe(1);
  expect(routeAfter(['now', 'during', 'untimed'])).toBe(1);
  expect(routeAfter([])).toBe(-1);
});

describe('dayRouteText', () => {
  const plain = (s: string) => s.replace(/[\u2068\u2069]/g, '').replaceAll('\u00a0', ' ');
  const say = (
    route: Partial<Parameters<typeof dayRoute>[0]>,
    today = false,
    out: string[] = [],
    lang: 'en' | 'he' = 'en',
  ) => {
    const r = dayRoute({ ...base, fromHere: today, stops: [], ...route })!;
    const { title, about, parts } = dayRouteText(r, out, today, messagesFor(lang).itinerary.route);
    return [title, about, ...parts.map((p) => `${p.name} (${p.about})`)].map(plain);
  };
  const stops = [at('a', 38.711), at('far', 38.79)];

  it('says where the route goes, how it does not, and what it leaves out by name', () => {
    expect(say({ stops: [...stops, { title: 'Pack' }] }, false, ['Lunch']).slice(0, 2)).toEqual([
      'Directions for the day',
      "From Home and back · 2 stops · by car or taxi · leaves out Pack (no place) · leaves out Lunch (you're not joining)",
    ]);
    expect(say({ stops, stay: { ...stay, isCheckIn: true } })[1]).toMatch(/^Ending at Home · /);
    expect(say({ stops, stay: { ...stay, isCheckOut: true } })[1]).toMatch(/^From Home · /);
    expect(say({ stops: stops.slice(0, 1) }, true)[1]).toBe('From here, ending at Home · 1 stop');
    expect(say({}, true).slice(0, 2)).toEqual(['Directions to Home', 'Where you stay']);
    expect(say({ stops }, false, ['Lunch', 'Fado'], 'he')[1]).toBe(
      'מ-Home ובחזרה · 2 עצירות · ברכב או במונית · בלי 2 שלא אצטרף אליהן',
    );
  });

  it('names each part of a long day with its own stops', () => {
    const many = [1, 2, 3, 4, 5].map((n) => at(`s${n}`, 38.71 + n / 1000));
    expect(say({ stops: many, maxStops: 4 }, true).slice(1)).toEqual([
      'From here, ending at Home · 5 stops',
      'Part 1 · 4 stops (Last stop: s4)',
      'Part 2 · 1 stop (Ends at Home)',
    ]);
  });

  it('ends where a ride leaves, or at the next stay', () => {
    const ride = { ride: '17:40 LIS → TLV', from: { title: 'LIS airport', text: 'LIS airport' } };
    expect(say({ stops: [...stops, ride] }, true)[1]).toBe(
      'From here, ending at LIS airport · 2 stops · by car or taxi · for the 17:40 LIS → TLV',
    );
    const leaving = { stay: { ...stay, isCheckOut: true } };
    expect(say({ ...leaving, stops: [stops[0]!, ride] })[1]).toBe(
      'From Home, ending at LIS airport · 1 stop · for the 17:40 LIS → TLV',
    );
    // nobody checks out that day, but the day still ends with the ride
    expect(say({ stops: [stops[0]!, ride] })[1]).toBe(
      'From Home, ending at LIS airport · 1 stop · for the 17:40 LIS → TLV',
    );
    const { airport: named } = messagesFor('he').bookingText;
    expect(named('שדה התעופה לוד')).toBe('שדה התעופה לוד');
    const airport = { ...ride.from, title: named('LIS') };
    expect(say({ stops: [stops[0]!, { ...ride, from: airport }] }, false, [], 'he')[1]).toBe(
      'מ-Home, מסתיים בשדה התעופה LIS · עצירה אחת · לקראת 17:40 LIS → TLV',
    );
    const nextStay = {
      ...stay,
      isCheckIn: true,
      title: 'Porto flat',
      place: at('porto', 41.15).place,
    };
    expect(say({ ...leaving, nextStay, stops })[1]).toMatch(/^From Home, ending at Porto flat · /);
    // two flats with one name
    const again = { ...nextStay, title: 'Home', place: at('flat', 38.72).place };
    expect(say({ ...leaving, nextStay: again, stops })[1]).toMatch(/^From Home, ending at Home · /);
    expect(say({ ...leaving, nextStay }, true)[0]).toBe('Directions to Porto flat');
  });

  it('leads to the airport when nothing comes before the flight', () => {
    const ride = {
      ride: '17:40 LIS → TLV',
      time: '17:40',
      from: { title: 'LIS airport', text: 'LIS airport', exact: true },
    };
    const leaving = { stay: { ...stay, isCheckOut: true }, stops: [ride] };
    expect(say(leaving)).toEqual([
      'Directions to LIS airport',
      'From Home · for the 17:40 LIS → TLV',
      'Part 1 · to LIS airport ()',
    ]);
    const named = {
      ...ride,
      from: { ...ride.from, title: messagesFor('he').bookingText.airport('LIS') },
    };
    expect(say({ ...leaving, stops: [named] }, false, [], 'he').slice(0, 2)).toEqual([
      'הוראות הגעה אל שדה התעופה LIS',
      'מ-Home · לקראת 17:40 LIS → TLV',
    ]);
    expect(say(leaving, true).slice(0, 2)).toEqual([
      'Directions to LIS airport',
      'for the 17:40 LIS → TLV',
    ]);
    // the flight's own card has the way when it's next
    expect(
      dayRoute({ ...base, ...leaving, fromHere: true, stops: [{ ...ride, next: true }] }),
    ).toBeNull();
    // unknown where it leaves, or from where
    expect(dayRoute({ ...base, ...leaving, stops: [{ ride: 'Flight' }] })).toBeNull();
    expect(dayRoute({ ...base, stay: null, stops: [ride] })).toBeNull();
  });

  it('on the day the group arrives, goes from the airport to the stay', () => {
    const lis = { title: 'LIS airport', text: 'Lisbon LIS airport', exact: true };
    const flight = { ride: '06:10 TLV → LIS', time: '06:10', from: { title: 'TLV' }, to: lis };
    const arriving = { stay: { ...stay, isCheckIn: true } };
    const checkIn = { title: 'Home', place: stay.place };
    expect(say({ ...arriving, stops: [flight, checkIn, stops[0]!] })[1]).toBe(
      'From LIS airport, ending at Home · 1 stop · after 06:10 TLV → LIS',
    );
    const r = dayRoute({ ...base, ...arriving, stops: [flight, checkIn, stops[0]!] })!;
    expect(q(r.parts[0]!.url)).toMatchObject({
      origin: 'Lisbon LIS airport',
      waypoints: '38.71,-9.13|38.711,-9.13',
      destination: '38.71,-9.13',
    });
    expect(say({ ...arriving, stops: [flight, checkIn] }).slice(0, 2)).toEqual([
      'Directions to Home',
      'From LIS airport · after 06:10 TLV → LIS',
    ]);
    // without knowing where from: it starts at the stay, and says so
    expect(say({ ...arriving, stops: [checkIn, ...stops] })[1]).toMatch(
      /^From Home and back · 2 stops/,
    );
    // a flight without a time comes last in the day, but nobody is there before it
    expect(
      say({ ...arriving, stops: [checkIn, ...stops, { ride: 'Flight', time: null }] })[1],
    ).toMatch(/^From Home and back · 2 stops · .* · after Flight$/);
    expect(
      dayRoute({ ...base, ...arriving, fromHere: true, stops: [stops[0]!, { ride: 'Flight' }] }),
    ).toMatchObject({ stops: 1, toStay: 'Home' });
  });

  it('on the day of a move by flight, one part to the airport and one from the next', () => {
    const [lis, opo] = ['LIS', 'OPO'].map((c) => ({ title: c, text: `${c} airport`, exact: true }));
    const flight = { ride: '12:00 LIS → OPO', time: '12:00', from: lis, to: opo };
    const move = {
      stay: { ...stay, isCheckOut: true },
      nextStay: { ...stay, isCheckIn: true, title: 'Flat', place: at('flat', 41.15).place },
    };
    expect(say({ ...move, stops: [flight] })).toEqual([
      'Directions for the day',
      'From Home, ending at Flat · without the ride itself: 12:00 LIS → OPO',
      'Part 1 · to LIS ()',
      'Part 2 · to Flat (From OPO)',
    ]);
  });

  it('on the day of a move, a ride without a time leaves no order to follow', () => {
    const move = {
      ...base,
      stay: { ...stay, isCheckOut: true },
      nextStay: { ...stay, isCheckIn: true, title: 'Flat', place: at('flat', 41.15).place },
      stops: [...stops, { ride: 'Flight', time: null }],
    };
    expect(dayRoute(move)).toBeNull();
    // today it may have left: the way goes on to the new stay
    expect(dayRoute({ ...move, fromHere: true, stops: [{ ride: 'Flight' }] })).toMatchObject({
      stops: 0,
      toStay: 'Flat',
    });
  });

  it('an early landing goes to the stay booked from the night before; a friend flying in is no route', () => {
    const [tlv, lis] = ['TLV', 'LIS'].map((c) => ({ title: c, text: `${c} airport`, exact: true }));
    const flight = { ride: '01:30 TLV → LIS', time: '01:30', from: tlv, to: lis };
    expect(say({ flight: 'ARRIVES', stops: [flight] }).slice(0, 2)).toEqual([
      'Directions to Home',
      'From LIS · after 01:30 TLV → LIS',
    ]);
    expect(dayRoute({ ...base, flight: 'JOINS', stops: [flight] })).toBeNull();
  });

  it('has no way back to a stay the group flew away from', () => {
    expect(dayRoute({ ...base, fromHere: true, flight: 'LEAVES', stops: [] })).toBeNull();
    const after = { ride: 'LIS → TLV' };
    expect(say({ flight: 'LEAVES', stops: [...stops, after] })[1]).toMatch(/^From Home · /);
  });

  it('has two lines for the board: how it goes and how many it leaves out', () => {
    const short = (today: boolean, on: typeof stops | { title: string }[], out: string[]) => {
      const r = dayRoute({ ...base, fromHere: today, stops: on })!;
      const text = dayRouteText(r, out, today, messagesFor('en').itinerary.route);
      return [text.short, text.shortWay, text.shortMissing].map(plain);
    };
    expect(short(false, [...stops, { title: 'Pack' }], ['Lunch'])).toEqual([
      'Directions · 2 stops',
      'by car or taxi',
      'leaves out 2 stops',
    ]);
    expect(short(true, [stops[0]!], [])).toEqual(['Rest of today · 1 stop', '', '']);
  });

  it('names the rides it goes around, and a part that is only the way back', () => {
    const ride = { ride: '09:30 Train to Porto' };
    const [title, about, ...parts] = say({ stops: [stops[0]!, ride, stops[1]!] });
    expect([title, about]).toEqual([
      'Directions for the day',
      'From Home and back · 2 stops · without the ride itself: 09:30 Train to Porto',
    ]);
    // how each goes, as they differ: the one before the train is a walk
    expect(parts[0]).toBe('Part 1 · 1 stop (Last stop: a · on foot)');
    expect(parts[1]).toMatch(/^Part 2 · 1 stop \(From far, ending at Home\)/);
    expect(say({ stops: [stops[0]!, ride, stops[1]!, ride, stops[0]!] })[1]).toMatch(
      / · leaves out far \(one stop is no route\)$/,
    );
    expect(say({ stops: [...stops, ride], stay: null })[1]).toBe(
      '2 stops · until 09:30 Train to Porto',
    );
    expect(say({ stops, maxStops: 2 })[3]).toMatch(/^Part 2 · back to Home \(\)/);
  });
});
