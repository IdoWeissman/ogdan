import { describe, expect, it } from 'vitest';
import { rightToLeft, rowsOf } from '../src/bookings/parse/layout.js';

const piece = (text: string, x: number, width: number) => ({ text, x, width, y: 100, height: 10 });

describe('rows that read from the right', () => {
  it('keeps a number stored in two touching pieces in its order', () => {
    const row = [piece('000147', 504, 28), piece('פוליסה', 534, 24), piece('555000', 476, 28)];
    expect(rowsOf(row, true)).toEqual([['פוליסה 555000000147']]);
  });

  it.each([
    ['18/067/', '377/1180000'],
    ['EX', '118170222'],
    ['972-3-', '5550147'],
  ])('joins %s and %s', (left, right) => {
    const row = [piece(right, 400, 50), piece(left, 370, 30), piece('פוליסה', 460, 24)];
    expect(rowsOf(row, true)).toEqual([[`פוליסה`, `${left}${right}`]]);
  });

  it('keeps columns that stand apart', () => {
    const row = [piece('26/12/2026', 300, 50), piece('01/01/2027', 200, 50), piece('מ', 400, 5)];
    expect(rowsOf(row, true)).toEqual([['מ', '26/12/2026', '01/01/2027']]);
  });
});

describe('rightToLeft', () => {
  it.each([
    ['18/067/377/1180000: פוליסה', 'פוליסה :18/067/377/1180000'],
    ['26/12/2026-מ', 'מ-26/12/2026'],
    ['972-3-5550148 .בטלפון 972-3-5550147 פקס', 'בטלפון 972-3-5550147 פקס. 972-3-5550148'],
    ['1. Flight to תל אביב', '1. Flight to תל אביב'],
    ['Policy 1234', 'Policy 1234'],
  ])('%s', (stored, read) => {
    expect(rightToLeft(stored)).toBe(read);
  });
});
