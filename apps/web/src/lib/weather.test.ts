import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './i18n/locale';
import {
  dayIcon,
  boardNote,
  dayNote,
  forecastLabel,
  forecastReaches,
  forecastText,
  readForecast,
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
    atTimes: false,
    withRain: false,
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

  const label = (f: DayWeather) =>
    forecastLabel(
      f.date,
      readForecast([f], { startDate: '2026-11-16', endDate: '2026-11-16' }, before, false),
    );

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
    expect(dayIcon(clear, at('21:00')).night).toBe(true);
    expect(dayIcon(clear, before).night).toBe(false);
    // before dawn the sunny day is still ahead
    expect(read(clear, at('05:00'))).toBe('Sunny · 12–16°');
    expect(label(clear)).toBe('Sunny, high 16°');
  });

  it('names rain beside worse weather, and weather that comes and goes', () => {
    expect(read({ condition: 'STORM', withRain: true })).toBe(
      'Rain and storms 09:00–14:00 · 12–16°',
    );
    expect(read({ from: null, until: null, atTimes: true })).toBe('Rain at times · 12–16°');
    expect(label({ ...wet, condition: 'SNOW', withRain: true })).toBe(
      'Rain and snow \u206609:00–14:00\u2069, high 16°',
    );
    setLocale('he');
    expect(read({ from: null, until: null, atTimes: true })).toBe('גשם לסירוגין · 12–16°');
  });

  it('draws rain for a part of the day apart from a wet day', () => {
    const showers = (f: Partial<DayWeather>, now = before) =>
      dayIcon({ ...wet, ...f }, now).showers;
    expect(showers({})).toBe(true);
    expect(showers({ from: null, until: '12:00' }, at('09:20'))).toBe(true);
    expect(showers({ from: null, until: null, atTimes: true })).toBe(true);
    expect(showers({ from: null, until: null })).toBe(false);
    expect(showers({ from: '08:00', until: '20:00' })).toBe(false);
    expect(showers({ condition: 'STORM' })).toBe(false);
    // today, of what's left
    expect(showers({ from: null, until: '16:00' }, at('14:00'))).toBe(true);
    expect(showers({ from: null, until: '20:00' }, at('14:00'))).toBe(false);
    // no sun after dark
    expect(showers({ from: '20:00', until: null }, at('19:00'))).toBe(false);
  });

  it('is worth asking for from a week before', () => {
    expect(forecastReaches('2026-11-16', '2026-11-20', '2026-11-09')).toBe(true);
    expect(forecastReaches('2026-11-16', '2026-11-20', '2026-11-20')).toBe(true);
    expect(forecastReaches('2026-11-16', '2026-11-20', '2026-11-08')).toBe(false);
    expect(forecastReaches('2026-11-16', '2026-11-20', '2026-11-21')).toBe(false);
  });
});

describe('readForecast', () => {
  const day = (date: string, until: string | null = null): DayWeather => ({
    date: `${date}T00:00:00.000Z`,
    low: 12,
    high: 16,
    condition: 'RAIN',
    from: null,
    until,
    atTimes: false,
    withRain: false,
    sunrise: '07:20',
    sunset: '17:20',
  });
  const trip = (startDate: string, endDate: string) => ({ startDate, endDate });
  const now = { today: '2026-11-17', time: '12:30' };

  it('leaves out a day that ended', () => {
    const list = [day('2026-11-16'), day('2026-11-17')];
    const all = readForecast(list, trip('2026-11-16', '2026-11-17'), now, false);
    expect([...all.byDay.keys()]).toEqual(['2026-11-17']);
    expect(all.ends).toBeNull();
  });

  it('says how far it reaches from the dates alone, so nothing moves when it comes', () => {
    for (const loading of [true, false]) {
      const long = readForecast([], trip('2026-11-16', '2026-11-26'), now, loading);
      expect(long.reaches).toBe(true);
      expect(long.ends).toBe(
        'The forecast reaches Tue, Nov 24. Later days fill in as they get closer.',
      );
      expect(readForecast([], trip('2026-11-16', '2026-11-24'), now, loading).ends).toBeNull();
    }
    const far = readForecast([], trip('2026-11-25', '2026-11-28'), now, false);
    expect(far.reaches).toBe(false);
    expect(far.ends).toBe('The forecast appears a week before each day.');
  });

  it('says why a day has none', () => {
    const read = (loading: boolean) =>
      readForecast([day('2026-11-17')], trip('2026-11-16', '2026-11-26'), now, loading);
    expect(dayNote('2026-11-16', read(false))).toBeNull();
    expect(dayNote('2026-11-17', read(false))).toBeNull();
    expect(dayNote('2026-11-18', read(true))).toBeNull();
    expect(dayNote('2026-11-18', read(false))).toBe('No forecast available');
    expect(dayNote('2026-11-25', read(true))).toBe('Forecast available on Wed, Nov 18');
    // on the board the first one speaks for the rest
    expect(boardNote('2026-11-18', read(false))).toBe('No forecast available');
    expect(boardNote('2026-11-19', read(false))).toBeNull();
    expect(boardNote('2026-11-25', read(false))).toBeNull();
    expect(boardNote('2026-11-18', read(true))).toBeNull();
    // and a screen reader hears it with the day
    expect(forecastLabel('2026-11-18', read(false))).toBe('No forecast available');
    const far = readForecast([], trip('2026-11-25', '2026-11-28'), now, false);
    expect(forecastLabel('2026-11-25', far)).toBeNull();
  });

  it("asks again once today's rain is over", () => {
    const outdated = (until: string | null) =>
      readForecast([day('2026-11-17', until)], trip('2026-11-17', '2026-11-17'), now, false)
        .outdated;
    expect(outdated('12:00')).toBe(true);
    expect(outdated('13:00')).toBe(false);
    expect(outdated(null)).toBe(false);
  });
});
