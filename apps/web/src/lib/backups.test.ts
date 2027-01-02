import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  backupsById,
  dropIdeas,
  forgetIdeas,
  keepIdeas,
  keptIdeas,
  MAX_BACKUPS,
  NO_WISHES,
  planAt,
  restoreIdeas,
  slotOf,
} from './backups';

it('gives a backup its plan’s time, never the one it was suggested for', () => {
  const surf = { id: 'surf', startTime: '08:00', partOfDay: null };
  const walk = { id: 'walk', startTime: null, partOfDay: 'AFTERNOON', backups: [surf] };
  const all = backupsById([walk, { id: 'lunch', startTime: '13:00', backups: [] }]);
  expect([...all.keys()]).toEqual(['surf']);
  expect(all.get('surf')).toEqual({
    activity: {
      id: 'surf',
      startTime: null,
      partOfDay: 'AFTERNOON',
      backups: [],
      replacedBooking: null,
    },
    plan: walk,
  });
});

it('says when a plan is as the time field has it', () => {
  expect(slotOf({ startTime: '20:00' })).toBe('20:00');
  expect(slotOf({ booking: { startLocal: '2026-12-30T19:30' } })).toBe('19:30');
  expect(slotOf({ partOfDay: 'EVENING' })).toBe('EVENING');
  expect(slotOf({})).toBe('');
});

describe('planAt', () => {
  const DAY = '2026-12-29';
  const lunch = { startTime: '13:00', durationMinutes: 90, backups: [] as unknown[] };

  const at = (plans: Parameters<typeof planAt>[0], when: string, minutes: number | null = null) =>
    planAt(plans, { when, minutes }, DAY);

  it('finds the plan it would meet, whichever starts first', () => {
    const plans = [{ startTime: null, backups: [] }, lunch];
    expect(at(plans, '13:00')).toBe(lunch);
    expect(at(plans, '14:15')).toBe(lunch);
    expect(at(plans, '14:30')).toBeUndefined();
    // starts before it, and is still on when it starts
    expect(at(plans, '12:00')).toBe(lunch);
    expect(at(plans, '11:30')).toBeUndefined();
    expect(at(plans, '12:00', 60)).toBeUndefined();
    expect(at(plans, '10:00', 240)).toBe(lunch);
  });

  it('takes an hour and a half when nobody said how long', () => {
    const walk = { startTime: '09:00', backups: [] };
    expect(at([walk], '10:15')).toBe(walk);
    expect(at([walk], '10:30')).toBeUndefined();
  });

  it('lasts as long as its booking says', () => {
    const fado = {
      startTime: '20:00',
      booking: { type: 'EVENT' as const, endLocal: `${DAY}T22:30:00` },
      backups: [],
    };
    expect(at([fado], '22:15')).toBe(fado);
    expect(at([fado], '22:30')).toBeUndefined();
  });

  it('is at its booking’s hour when it has none of its own', () => {
    const fado = {
      startTime: null,
      booking: {
        type: 'EVENT' as const,
        startLocal: `${DAY}T20:00:00`,
        endLocal: `${DAY}T22:30:00`,
      },
      backups: [],
    };
    expect(at([fado], '20:30')).toBe(fado);
    expect(at([fado], '18:00')).toBeUndefined();
  });

  it('keeps to the plan that was chosen while they still meet', () => {
    const a = { id: 'a', startTime: '11:00', backups: [] };
    const b = { id: 'b', startTime: '12:30', backups: [] };
    const time = { when: '12:15', minutes: null };
    expect(planAt([a, b], time, DAY)).toBe(a);
    expect(planAt([a, b], { ...time, chosen: 'b' }, DAY)).toBe(b);
  });

  it('finds the plan for the same part of the day', () => {
    const walk = { startTime: null, partOfDay: 'AFTERNOON', backups: [] };
    expect(at([lunch, walk], 'AFTERNOON')).toBe(walk);
    expect(at([lunch, walk], 'MORNING')).toBeUndefined();
  });

  it('leaves out any time and stays, and names a full plan only when no other is on', () => {
    const full = { ...lunch, backups: Array(MAX_BACKUPS).fill({}) };
    expect(at([lunch], '')).toBeUndefined();
    expect(at([{ ...lunch, booking: { type: 'STAY' as const } }], '13:00')).toBeUndefined();
    expect(at([full], '13:00')).toBe(full);
    expect(at([full, lunch], '13:00')).toBe(lunch);
  });
});

describe('the AI’s ideas across a reload', () => {
  const ideas = (title: string) => ({
    ideas: [{ title, why: 'Indoors.', onePlace: true }],
    chosen: new Set([title]),
    wishes: NO_WISHES,
  });
  let text = '';
  const reload = (from: string | null = text) => {
    restoreIdeas(null, () => undefined);
    forgetIdeas();
    restoreIdeas(from, (next) => (text = next));
  };
  afterEach(() => vi.useRealTimers());

  it('keeps them with their ticks, until they’re added, a week later, or a sign-out', () => {
    vi.useFakeTimers();
    reload(null);
    keepIdeas('walk', ideas('Tiles'));
    // a question still out has nothing to keep
    keepIdeas('lunch', { ...ideas('x'), ideas: [], asking: Promise.resolve() });
    reload();
    expect([...keptIdeas.keys()]).toEqual(['walk']);
    expect(keptIdeas.get('walk')).toEqual(ideas('Tiles'));
    vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);
    reload();
    expect(keptIdeas.size).toBe(0);
    keepIdeas('walk', ideas('Tiles'));
    dropIdeas('walk');
    expect(text).toBe('[]');
    keepIdeas('walk', ideas('Tiles'));
    forgetIdeas();
    expect(text).toBe('[]');
  });

  it('keeps the latest few, and never what it can’t read', () => {
    vi.useFakeTimers();
    reload(null);
    for (const key of ['a', 'b', 'c', 'd']) {
      vi.advanceTimersByTime(1000);
      keepIdeas(key, ideas(key));
    }
    reload();
    expect([...keptIdeas.keys()].sort()).toEqual(['b', 'c', 'd']);
    for (const bad of ['{', '{}', '[["a"]]', '[["a",1]]', '[["a",1,[null],[],{}]]']) {
      reload(bad);
      expect(keptIdeas.size).toBe(0);
    }
  });
});
