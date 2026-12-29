import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './i18n/locale';
import { weatherText, type Weather } from './weather';

const rain: Weather = {
  date: '2026-11-16T00:00:00.000Z',
  temperature: 14,
  condition: 'RAIN',
  until: '15:00',
};

describe('weatherText', () => {
  afterEach(() => setLocale('en'));

  it('says the weather now, and until when', () => {
    expect(weatherText(rain, '2026-11-16', 'day')).toBe('14° · Rain until 15:00');
    expect(weatherText({ ...rain, until: null }, '2026-11-16', 'day')).toBe('14° · Rain');
  });

  it("isn't sunny at night, unless it is a forecast for the day", () => {
    const clear: Weather = { ...rain, condition: 'CLEAR', until: null };
    expect(weatherText(clear, '2026-11-16', 'night')).toBe('14° · Clear');
    expect(weatherText(clear, '2026-11-12', 'night')).toBe('Mon, Nov 16: 14° · Sunny');
  });

  it('speaks Hebrew', () => {
    setLocale('he');
    expect(weatherText(rain, '2026-11-16', 'day')).toBe('14° · גשם עד 15:00');
  });
});
