import { describe, expect, it } from 'vitest';
import {
  bookingStop,
  dayRoute,
  legRoute,
  MAX_STOPS,
  planStop,
  routeAfter,
  stillToGo,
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
    // how far a typed place is, nobody knows: Google picks the way
    expect(q(r.parts[0]!.url)).not.toHaveProperty('travelmode');
  });

  it('counts the same place twice in a row once, and needs two stops', () => {
    expect(dayRoute({ ...base, stops: [typed('Sintra'), typed('Sintra')] })).toBeNull();
    expect(dayRoute({ ...base, stops: [at('a', 38.711)] })).toBeNull();
  });

  it('drives when the group drives, and leaves long hops to Google', () => {
    const stops = [at('a', 38.711), at('far', 38.79)];
    expect(q(dayRoute({ ...base, stops })!.parts[0]!.url)).not.toHaveProperty('travelmode');
    expect(q(dayRoute({ ...base, getAround: 'DRIVE', stops })!.parts[0]!.url).travelmode).toBe(
      'driving',
    );
  });

  it('splits a day with more stops than Maps takes; each part starts where the last ended', () => {
    const stops = [1, 2, 3, 4, 5].map((n) => at(`s${n}`, 38.71 + n / 1000));
    const { parts } = dayRoute({ ...base, maxStops: 4, stops })!;
    expect(parts.map((p) => [p.from, p.to, p.stops])).toEqual([
      ['Home', 's4', 4],
      ['s4', 'Home', 1],
    ]);
    expect(q(parts[0]!.url).waypoint_place_ids).toBe('s1|s2|s3');
    expect(q(parts[1]!.url)).toMatchObject({ origin_place_id: 's4', waypoint_place_ids: 's5' });
  });

  it('looks for typed locations in the destination, but leaves whole addresses alone', () => {
    const stops = ['Bairro Alto', 'Lisbon Oriente Station', 'Rua 1, Sintra'].map(typed);
    const url = dayRoute({ ...base, destination: 'Lisbon, Portugal', stops })!.parts[0]!.url;
    expect(q(url).waypoints).toBe(
      'Bairro Alto, Lisbon, Portugal|Lisbon Oriente Station|Rua 1, Sintra',
    );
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

  it('today, stops before a flight still ahead, and never goes on to the stay past it', () => {
    const today = { ...base, fromHere: true };
    const [a, b, c] = [at('a', 38.711), at('b', 38.712), at('c', 38.79)];
    expect(dayRoute({ ...today, stops: [null] })).toBeNull();
    expect(dayRoute({ ...today, stops: [null, c] })).toBeNull();
    const r = dayRoute({ ...today, stops: [a, b, null, c] })!;
    expect(r).toMatchObject({ stops: 2, toStay: null });
    expect(q(r.parts[0]!.url).destination_place_id).toBe('b');
    // a later day is read as a whole
    expect(dayRoute({ ...base, stops: [a, null, c] })!.stops).toBe(2);
  });

  it('says when a route is too long to walk and Google has no public transport for it', () => {
    const near = [at('a', 38.711), at('b', 38.712)];
    const far = [at('a', 38.711), at('far', 38.79)];
    expect(dayRoute({ ...base, stops: near })!.noTransit).toBe(false);
    expect(dayRoute({ ...base, stops: far })!.noTransit).toBe(true);
    expect(dayRoute({ ...base, getAround: 'DRIVE', stops: far })!.noTransit).toBe(false);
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
  expect(bookingStop(b, false)?.text).toBe('Bairro Alto, Rua 1');
  expect(bookingStop(b, true)).toBeNull();
  expect(bookingStop({ ...b, type: 'FLIGHT' }, false)).toBeNull();
});

it('a plan falls back to its booking, and one that stands for a ride is no stop', () => {
  const booking = { type: 'EVENT', location: 'Bairro Alto', segments: [], place: null };
  const plan = { title: 'Fado night', location: null, place: null, booking };
  expect(planStop(plan)).toMatchObject({ title: 'Fado night', text: 'Bairro Alto' });
  expect(planStop({ ...plan, location: 'Chiado' })?.text).toBe('Chiado');
  expect(planStop({ ...plan, booking: { ...booking, segments: [{}] } })).toBeNull();
  expect(planStop({ ...plan, booking: null })?.text).toBeUndefined();
});

it('today, goes on from what is on now, never back to a plan before it', () => {
  // an evening plan, then a show that has started, then something later
  expect(stillToGo(['done', 'during', 'now', 'next'])).toEqual([false, false, false, true]);
  // they aren't at a plan they're out of
  expect(stillToGo(['during', 'now', 'next'], [false, true, false])).toEqual([true, false, true]);
  // nothing has started since: the plan for this part of the day is still to come
  expect(stillToGo(['now', 'during', 'next', 'ahead'])).toEqual([false, true, true, true]);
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
    return [title, about, ...parts.map((p) => `${p.name} (${p.stops})`)].map(plain);
  };
  const stops = [at('a', 38.711), at('far', 38.79)];

  it('says where the route goes, how it does not, and what it leaves out by name', () => {
    expect(say({ stops: [...stops, { title: 'Pack' }] }, false, ['Lunch']).slice(0, 2)).toEqual([
      'Directions for the day',
      "From Home and back · 2 stops · not by public transport · leaves out Pack (no place) · leaves out Lunch (you're not joining)",
    ]);
    expect(say({ stops, stay: { ...stay, isCheckIn: true } })[1]).toMatch(/^Ending at Home · /);
    expect(say({ stops, stay: { ...stay, isCheckOut: true } })[1]).toMatch(/^From Home · /);
    expect(say({ stops: stops.slice(0, 1) }, true)[1]).toBe('From here, ending at Home · 1 stop');
    expect(say({}, true).slice(0, 2)).toEqual(['Directions to Home', 'Where you stay']);
    expect(say({ stops }, false, ['Lunch', 'Fado'], 'he')[1]).toBe(
      'מ-Home ובחזרה · 2 עצירות · לא בתחבורה ציבורית · בלי 2 שלא אצטרף אליהן',
    );
  });

  it('names each part of a long day with its own stops', () => {
    const many = [1, 2, 3, 4, 5].map((n) => at(`s${n}`, 38.71 + n / 1000));
    expect(say({ stops: many, maxStops: 4 }, true).slice(1)).toEqual([
      'From here, ending at Home · 5 stops',
      'Part 1: here to s4 (4 stops)',
      'Part 2: s4 to Home (1 stop)',
    ]);
  });
});
