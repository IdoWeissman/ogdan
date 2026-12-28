import { expect, it } from 'vitest';
import { CASES } from '../evals/insurance/cases.js';
import { readInsurance } from '../src/documents/insurance.js';

it.each(CASES)('reads the invented policy $id', ({ rows, trip, expect: right }) => {
  expect(readInsurance(rows, trip)).toMatchObject(right);
});
