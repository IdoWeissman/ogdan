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
  const lunch = { startTime: '13:00', durationMinutes: 90, backups: [] as unknown[] };

  it('finds the plan that is on then, from its start until its end', () => {
    const at = (when: string) => planAt([{ startTime: null, backups: [] }, lunch], when);
    expect(at('13:00')).toBe(lunch);
    expect(at('14:15')).toBe(lunch);
    expect(at('14:30')).toBeUndefined();
    expect(at('12:45')).toBeUndefined();
  });

  it('takes an hour when nobody said how long', () => {
    const walk = { startTime: '09:00', backups: [] };
    expect(planAt([walk], '09:45')).toBe(walk);
    expect(planAt([walk], '10:00')).toBeUndefined();
  });

  it('leaves out any time, parts of the day, and plans that take no more', () => {
    expect(planAt([lunch], '')).toBeUndefined();
    expect(planAt([lunch], 'AFTERNOON')).toBeUndefined();
    expect(planAt([{ ...lunch, booking: { type: 'STAY' } }], '13:00')).toBeUndefined();
    expect(planAt([{ ...lunch, backups: Array(MAX_BACKUPS).fill({}) }], '13:00')).toBeUndefined();
  });
});
