import { expect, it } from 'vitest';
import { backupsById } from './backups';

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
