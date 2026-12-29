import { afterEach, describe, expect, it } from 'vitest';
import { currencySymbol, formatDateRange, formatMoney, inAppDirection, linePart } from './format';
import { setLocale } from './i18n/locale';

describe('format', () => {
  it('finds the currency symbol, falling back to the code', () => {
    expect(currencySymbol('EUR')).toBe('€');
    expect(currencySymbol('XYZ')).toBe('XYZ');
  });
  it('formats a same-month range with an en dash', () => {
    expect(formatDateRange('2027-05-14', '2027-05-19')).toBe('May 14 – 19');
  });
  it('formats a cross-month range', () => {
    expect(formatDateRange('2027-05-30', '2027-06-02')).toBe('May 30 – Jun 2');
  });
  it('formats signed money with a real minus sign', () => {
    expect(formatMoney(42.1, 'EUR', true)).toBe('+€42.10');
    expect(formatMoney(-64.2, 'EUR', true)).toBe('−€64.20');
  });
});

describe('lines that mix Hebrew and English', () => {
  afterEach(() => setLocale('en'));

  it('keeps a short part on one line, and lets a long one wrap', () => {
    expect(linePart('Lisbon, Portugal')).toBe('Lisbon,\u00a0Portugal');
    expect(linePart('San Francisco, United States')).toBe('San\u00a0Francisco, United\u00a0States');
  });

  it("isolates a part in Hebrew, so a name doesn't join the number after it", () => {
    setLocale('he');
    expect(linePart('29 בדצמ׳')).toBe('\u206829\u00a0בדצמ׳\u2069');
  });

  it('reads in the language of the app, whatever the first name is written in', () => {
    expect(inAppDirection('Fado night starts at 20:00')).toBe('Fado night starts at 20:00');
    expect(inAppDirection('פאדו starts at 20:00')).toBe('\u200eפאדו starts at 20:00');
    expect(inAppDirection('"פאדו" starts at 20:00')).toBe('\u200e"פאדו" starts at 20:00');
    expect(inAppDirection('3 לילות · Tomorrow')).toBe('\u200e3 לילות · Tomorrow');
    setLocale('he');
    expect(inAppDirection('Fado night מתחיל ב-20:00')).toBe('\u200fFado night מתחיל ב-20:00');
  });
});
