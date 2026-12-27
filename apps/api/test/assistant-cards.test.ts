import { expect, it } from 'vitest';
import { CUT_SHORT } from '../src/assistant/agent.js';
import { translateError } from '../src/i18n/errors.js';
import { withCards, withoutCards } from '../src/assistant/cards.js';

it('tells the assistant what became of its suggestions, apart from what the user wrote', () => {
  expect(withCards('Make it 20', [])).toBe('Make it 20');
  const asked = withCards('Make it 20', [
    { what: 'Add expense: Taxi · €18.00', state: 'added' },
    { what: 'Add booking: "Tram"', state: 'waiting' },
  ]);
  expect(asked).toMatch(/^Make it 20\n\n\[Note from the app, not written by the user\./);
  expect(asked).toContain('1. "Add expense: Taxi · €18.00": the user added it to the trip');
  expect(asked).toContain('2. "Add booking: \\"Tram\\"": not confirmed yet');
  expect(withoutCards(asked)).toBe('Make it 20');
});

it('has the cut-short line in Hebrew', () => {
  expect(translateError(CUT_SHORT, 'he')).toContain('נקטעה');
});
