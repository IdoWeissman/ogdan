import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './i18n/locale';
import {
  clearAtNight,
  forecastByDay,
  forecastEnds,
  forecastLabel,
  forecastReaches,
  forecastText,
  weatherText,
  type DayWeather,
  type Weather,
} from './weather';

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

describe('the forecast of a day', () => {
  afterEach(() => setLocale('en'));
  const wet: DayWeather = {
    date: '2026-11-16T00:00:00.000Z',
    low: 12,
    high: 16,
    condition: 'RAIN',
    from: '09:00',
    until: '14:00',
    sunrise: '07:20',
    sunset: '17:20',
  };
  const before = { today: '2026-11-15', time: '20:00' };
  const at = (time: string) => ({ today: '2026-11-16', time });
  /** Without the isolates that keep numbers in order. */
  const read = (f: Partial<DayWeather>, now = before) => {
    const { when, degrees } = forecastText({ ...wet, ...f }, now);
    return `${when} · ${degrees}`.replace(/[\u2066\u2069]/g, '');
  };

  it('says what to expect and when, with the low and the high', () => {
    expect(read({})).toBe('Rain 09:00–14:00 · 12–16°');
    expect(read({ from: null })).toBe('Rain until 14:00 · 12–16°');
    expect(read({ until: null })).toBe('Rain from 09:00 · 12–16°');
    expect(read({ condition: 'CLEAR', from: null, until: null })).toBe('Sunny · 12–16°');
    setLocale('he');
    expect(read({})).toBe('גשם 09:00–14:00 · 12–16°');
    expect(read({ until: null })).toBe('גשם מ-09:00 · 12–16°');
  });

  it('keeps the low first in Hebrew, and a minus on its number', () => {
    setLocale('he');
    expect(forecastText(wet, before).degrees).toBe('\u206612–16°\u2069');
    expect(read({ low: -3, high: 2 })).toContain('−3° עד 2°');
    setLocale('en');
    expect(read({ low: -3, high: 2 })).toContain('−3° to 2°');
    expect(read({ low: -3, high: -3 })).toMatch(/ · −3°$/);
  });

  it('today drops a time that has passed', () => {
    expect(read({}, at('09:20'))).toBe('Rain until 14:00 · 12–16°');
    expect(read({}, at('14:00'))).toBe('Rain · 12–16°');
  });

  it("isn't sunny after dark today", () => {
    const clear = { ...wet, condition: 'CLEAR' as const, from: null, until: null };
    expect(read(clear, at('21:00'))).toBe('Clear · 12–16°');
    expect(clearAtNight(clear, at('21:00'))).toBe(true);
    expect(clearAtNight(clear, before)).toBe(false);
    expect(forecastLabel(clear, before)).toBe('Sunny, high 16°');
  });

  it('is worth asking for from a week before', () => {
    expect(forecastReaches(['2026-11-16', '2026-11-20'], '2026-11-09')).toBe(true);
    expect(forecastReaches(['2026-11-16'], '2026-11-08')).toBe(false);
    expect(forecastReaches(['2026-11-16'], '2026-11-17')).toBe(false);
  });

  it('leaves out a day that ended, and says how far it reaches', () => {
    const next = { ...wet, date: '2026-11-17T00:00:00.000Z' };
    const byDay = forecastByDay([wet, next], '2026-11-17');
    expect([...byDay.keys()]).toEqual(['2026-11-17']);
    expect(forecastEnds([{ date: '2026-11-17' }], byDay)).toBeNull();
    expect(forecastEnds([{ date: '2026-11-17' }, { date: '2026-11-18' }], byDay)).toBe(
      'The forecast reaches Tue, Nov 17. Later days fill in as they get closer.',
    );
    expect(forecastEnds([{ date: '2026-11-18' }], new Map())).toBeNull();
  });
});
