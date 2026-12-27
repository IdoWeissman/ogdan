import { describe, expect, it } from 'vitest';
import { scoreCase } from '../evals/importer/score.js';
import type { Draft } from '../src/bookings/parse/types.js';

const draft = (over: Partial<Draft>): Draft =>
  ({
    type: 'STAY',
    title: 'Example Inn',
    startLocal: '2027-05-14',
    price: '450.00',
    currency: 'EUR',
    segments: [],
    toCheck: [],
    ...over,
  }) as unknown as Draft;
const right = { title: 'Example Inn', start: '2027-05-14', price: '450.00', currency: 'EUR' };

describe('importer eval scoring', () => {
  it('tells a wrong value nobody is warned about from a marked one', () => {
    const { misses } = scoreCase(
      [right],
      [draft({ startLocal: '2028-05-14', price: '45.00', toCheck: ['price'] })],
    );
    expect(misses.map((m) => [m.field, m.marked])).toEqual([
      ['start', false],
      ['price', true],
    ]);
  });

  it('counts right values marked anyway', () => {
    const score = scoreCase([right], [draft({ toCheck: ['price'] })]);
    expect(score.misses).toEqual([]);
    // One mark on the price warns about its currency too.
    expect(score.needlessMarks.map((m) => m.field)).toEqual(['price', 'currency']);
  });

  it('never calls a missing booking marked, and an extra one only when it is', () => {
    const count = (drafts: Draft[], expected = [right]) =>
      scoreCase(expected, drafts).misses.find((m) => m.field === 'count')?.marked;
    expect(count([])).toBe(false);
    expect(count([draft({}), draft({ title: 'Other Inn' })])).toBe(false);
    expect(count([draft({}), draft({ title: 'Other Inn', toCheck: ['title'] })])).toBe(true);
    expect(count([draft({})])).toBeUndefined();
  });
});
