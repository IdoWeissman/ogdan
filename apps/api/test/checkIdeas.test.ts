import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkIdeas, sameName, type Visit } from '../src/places/checkIdeas.js';
import type { FoundPlace, PlacesClient } from '../src/places/google.js';

afterEach(() => vi.restoreAllMocks());

const at = (hour: number) => ({ from: hour * 60, to: hour * 60 });
const BELEM = { lat: 38.6979, lng: -9.2068 };
// a Tuesday
const visit: Visit = {
  destination: 'Lisbon, Portugal',
  date: '2027-06-01',
  starts: at(15),
  minutes: 90,
  plan: BELEM,
  near: [BELEM],
  taken: [],
};
const daily = (open: number, close: number, days = [0, 1, 2, 3, 4, 5, 6]) =>
  days.map((day) => ({
    open: { day, hour: open, minute: 0 },
    close: { day, hour: close, minute: 0 },
  }));
const found = (name: string, rest: Partial<FoundPlace> = {}): FoundPlace => ({
  googlePlaceId: `id-${name}`,
  name,
  address: 'Rua 1',
  kind: null,
  ...BELEM,
  closedDown: false,
  periods: daily(10, 18),
  ...rest,
});
const idea = (place: string | null) => ({
  title: place ?? 'Pastry shops',
  place,
  location: 'Belém',
  durationMinutes: 60,
});
/** What is left of these ideas, when Google has these places. */
const left = async (
  names: (string | null)[],
  have: Record<string, FoundPlace | Error>,
  over: Partial<Visit> = {},
  allow = vi.fn(async (_n: number) => true),
  most = 5,
) => {
  const find = vi.fn(async (query: string) => {
    const hit = Object.entries(have).find(([name]) => query.startsWith(name))?.[1];
    if (hit instanceof Error) throw hit;
    return hit ? [hit] : [];
  });
  const got = await checkIdeas(
    names.map(idea),
    { ...visit, ...over },
    {
      places: { find } as unknown as PlacesClient,
      allow,
      most,
    },
  );
  return { got: got.map((s) => [s.title, s.place?.openThen]), find, allow };
};

describe('checkIdeas', () => {
  it('keeps what is open then, and what is no single place', async () => {
    const { got, find } = await left(['Coach', null], { Coach: found('Coach Museum') });
    expect(got).toEqual([
      ['Coach', true],
      ['Pastry shops', undefined],
    ]);
    expect(find.mock.calls).toEqual([['Coach, Belém, Lisbon, Portugal', BELEM]]);
  });

  it('says how far each is from the plan, and which is no single place', async () => {
    const places = {
      find: async () => [found('Coach', { lat: 38.7429 })],
    } as unknown as PlacesClient;
    const ask = (plan: Visit['plan']) =>
      checkIdeas(
        ['Coach', null].map(idea),
        { ...visit, plan },
        { places, allow: async () => true, most: 5 },
      );
    const [coach, shops] = await ask(BELEM);
    expect(coach!.place!.metresAway).toBeGreaterThan(4_950);
    expect(coach!.place!.metresAway).toBeLessThan(5_050);
    expect([coach!.onePlace, shops!.onePlace, shops!.place]).toEqual([true, false, null]);
    expect((await ask(null))[0]!.place!.metresAway).toBeNull();
  });

  it.each([
    ['isn’t on the map', {}],
    ['is another place', { Coach: found('Bakery') }],
    ['has closed down', { Coach: found('Coach', { closedDown: true }) }],
    ['is closed that day', { Coach: found('Coach', { periods: daily(10, 18, [0, 1, 3]) }) }],
    ['closes too soon', { Coach: found('Coach', { periods: daily(9, 15) }) }],
    ['is far away', { Coach: found('Coach', { lat: 41.1 }) }],
  ])('leaves out one that %s', async (_why, have) => {
    expect((await left(['Coach'], have)).got).toEqual([]);
  });

  it('leaves out what is on the trip already, or suggested twice', async () => {
    const coach = found('Coach');
    expect((await left(['Coach'], { Coach: coach }, { taken: ['id-Coach'] })).got).toEqual([]);
    const twice = await left(['Coach', 'Coach Museum'], { Coach: coach });
    expect(twice.got).toEqual([['Coach', true]]);
  });

  it('doesn’t say it’s open when the hours or the day aren’t known', async () => {
    const coach = { Coach: found('Coach', { periods: [] }) };
    expect((await left(['Coach'], coach)).got).toEqual([['Coach', null]]);
    const undated = await left(['Coach'], { Coach: found('Coach') }, { date: null });
    expect(undated.got).toEqual([['Coach', null]]);
  });

  it('takes any hour of a part of the day', async () => {
    const bar = { Coach: found('Coach', { periods: daily(20, 23) }) };
    const evening = { starts: { from: 18 * 60, to: 23 * 60 } };
    expect((await left(['Coach'], bar, evening)).got).toEqual([['Coach', true]]);
    expect((await left(['Coach'], bar, { starts: at(18) })).got).toEqual([]);
  });

  it('only looks up later ones when earlier ones fall out, and counts each first', async () => {
    const have = { A1: found('A1'), C3: found('C3'), D4: found('D4') };
    const { got, find, allow } = await left(['A1', 'B2', 'C3', 'D4'], have, {}, undefined, 2);
    expect(got).toEqual([
      ['A1', true],
      ['C3', true],
    ]);
    expect(find).toHaveBeenCalledTimes(3);
    expect(allow.mock.calls).toEqual([[2], [1]]);
  });

  it('keeps them unchecked when Google fails or the day’s checks are used up', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const down = await left(['Coach'], { Coach: new Error('down') });
    expect(down.got).toEqual([['Coach', undefined]]);
    const none = await left(
      ['Coach'],
      {},
      {},
      vi.fn(async () => false),
    );
    expect(none.got).toEqual([['Coach', undefined]]);
    expect(none.find).not.toHaveBeenCalled();
  });
});

it.each([
  ['Jeronimos Monastery', 'Mosteiro dos Jerónimos', true],
  ['National Coach Museum', 'National Tile Museum', false],
  ['Lisbon Story Centre', 'Lisbon Cathedral', false],
  ['Café Lisboa', 'Lisboa Café', true],
  ['Lisbon Museum', 'Museum of Lisbon', true],
  ['National Museum', 'Coach Museum', false],
  ['Museum of Fado', 'Museum of the Orient', false],
  ['Jardim da Estrela', 'Museu da Farmácia', false],
  ['St. George’s Castle (Castelo de São Jorge)', 'Castelo de São Jorge', true],
])('%s is %s: %s', (asked, got, same) => {
  expect(sameName(asked, got, 'Lisbon, Portugal')).toBe(same);
});
