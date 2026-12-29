import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './i18n/locale';
import { weatherText, type Weather } from './weather';

const rain: Weather = {
  date: '2026-11-16T00:00:00.000Z',
  temperature: 14,
  condition: 'RAIN',
  until: '15:00',
  next: 'CLEAR',
  sunrise: '07:20',
  sunset: '17:20',
};

describe('weatherText', () => {
  afterEach(() => setLocale('en'));

  it('says the weather now, and until when', () => {
    expect(weatherText(rain, '2026-11-16', '09:20', 'day')).toBe('14° · Rain until 15:00');
    expect(weatherText({ ...rain, until: null }, '2026-11-16', '09:20', 'day')).toBe('14° · Rain');
  });

  it("isn't sunny at night, unless it is a forecast for the day", () => {
    const clear: Weather = { ...rain, condition: 'CLEAR', until: null };
    expect(weatherText(clear, '2026-11-16', '09:20', 'night')).toBe('14° · Clear');
    expect(weatherText(clear, '2026-11-12', '09:20', 'night')).toBe(
      'Mon, Nov 16: high 14° · Sunny',
    );
  });

  it('says what comes next when that is the news', () => {
    const at = (w: Partial<Weather>) =>
      weatherText({ ...rain, ...w }, '2026-11-16', '09:20', 'day');
    expect(at({ condition: 'CLEAR', next: 'RAIN' })).toBe('14° · Sunny, rain from 15:00');
    expect(at({ next: 'STORM' })).toBe('14° · Rain, storms from 15:00');
    expect(at({ condition: 'CLOUDY' })).toBe('14° · Cloudy, sunny from 15:00');
    expect(at({ condition: 'CLOUDY', until: '19:00' })).toBe('14° · Cloudy, clear from 19:00');
    setLocale('he');
    expect(at({ condition: 'CLEAR', next: 'RAIN' })).toBe('14° · שמשי, גשם מ-15:00');
  });

  it('drops a time that has passed', () => {
    expect(weatherText(rain, '2026-11-16', '15:00', 'day')).toBe('14° · Rain');
  });

  it('keeps the minus in front of the number, in Hebrew too', () => {
    const cold: Weather = { ...rain, condition: 'SNOW', temperature: -3, until: null };
    expect(weatherText(cold, '2026-11-16', '09:20', 'day')).toBe('\u2066−3°\u2069 · Snow');
    setLocale('he');
    expect(weatherText(cold, '2026-11-16', '09:20', 'day')).toBe('\u2066−3°\u2069 · שלג');
  });

  it('speaks Hebrew', () => {
    setLocale('he');
    expect(weatherText(rain, '2026-11-16', '09:20', 'day')).toBe('14° · גשם עד 15:00');
  });
});
