import { describe, expect, it } from 'vitest';
import { backupsById, MAX_BACKUPS, planAt } from './backups';

it('gives a backup its plan’s time, never the one it was suggested for', () => {
  const surf = { id: 'surf', startTime: '08:00', partOfDay: null };
  const walk = { id: 'walk', startTime: null, partOfDay: 'AFTERNOON', backups: [surf] };
  const all = backupsById([walk, { id: 'lunch', startTime: '13:00', backups: [] }]);
  expect([...all.keys()]).toEqual(['surf']);
  expect(all.get('surf')).toEqual({
    activity: { id: 'surf', startTime: null, partOfDay: 'AFTERNOON', backups: [] },
    plan: walk,
  });
});

describe('planAt', () => {
  const DAY = '2026-12-29';
  const lunch = { startTime: '13:00', durationMinutes: 90, backups: [] as unknown[] };

  it('finds the plan that is on then, from its start until its end', () => {
    const at = (when: string) => planAt([{ startTime: null, backups: [] }, lunch], when, DAY);
    expect(at('13:00')).toBe(lunch);
    expect(at('14:15')).toBe(lunch);
    expect(at('14:30')).toBeUndefined();
    expect(at('12:45')).toBeUndefined();
  });

  it('takes an hour and a half when nobody said how long', () => {
    const walk = { startTime: '09:00', backups: [] };
    expect(planAt([walk], '10:15', DAY)).toBe(walk);
    expect(planAt([walk], '10:30', DAY)).toBeUndefined();
  });

  it('lasts as long as its booking says', () => {
    const fado = {
      startTime: '20:00',
      booking: { type: 'EVENT' as const, endLocal: `${DAY}T22:30:00` },
      backups: [],
    };
    expect(planAt([fado], '22:15', DAY)).toBe(fado);
    expect(planAt([fado], '22:30', DAY)).toBeUndefined();
  });

  it('leaves out any time, parts of the day, and plans that take no more', () => {
    expect(planAt([lunch], '', DAY)).toBeUndefined();
    expect(planAt([lunch], 'AFTERNOON', DAY)).toBeUndefined();
    expect(
      planAt([{ ...lunch, booking: { type: 'STAY' as const } }], '13:00', DAY),
    ).toBeUndefined();
    expect(
      planAt([{ ...lunch, backups: Array(MAX_BACKUPS).fill({}) }], '13:00', DAY),
    ).toBeUndefined();
  });
});
