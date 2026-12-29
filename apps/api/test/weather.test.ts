import { describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/config.js';
import type { WeatherCondition } from '../src/graphql/__generated__/resolvers-types.js';
import {
  conditionOf,
  demoWeather,
  openMeteo,
  pickPlace,
  toForecast,
  tripWeather,
  type Forecast,
} from '../src/weather/forecast.js';

const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db', JWT_SECRET: 'x'.repeat(32) };
const trip = { startDate: '2026-11-15', endDate: '2026-11-20' };

/** Rain until 15:00 on Nov 16, with one dry hour at 11:00. */
const forecast: Forecast = {
  now: { temperature: 14, condition: 'RAIN' },
  hours: Array.from({ length: 24 }, (_, h) => ({
    time: `2026-11-16T${String(h).padStart(2, '0')}:00`,
    condition: h === 11 || h >= 15 ? 'CLEAR' : 'RAIN',
  })),
  days: ['2026-11-14', '2026-11-15', '2026-11-16'].map((date, i) => ({
    date,
    high: 20 + i,
    condition: 'CLOUDY',
    sunrise: `07:1${i}`,
    sunset: `17:2${i}`,
  })),
};

describe('tripWeather', () => {
  it('is the weather now during the trip, with when it changes', () => {
    expect(tripWeather(forecast, trip, '2026-11-16T09:20')).toEqual({
      date: new Date('2026-11-16T00:00:00Z'),
      temperature: 14,
      condition: 'RAIN',
      until: '15:00',
      next: 'CLEAR',
      sunrise: '07:12',
      sunset: '17:22',
    });
  });

  it('names what lasts, not an odd hour on the way to it', () => {
    const then = (...conditions: WeatherCondition[]) => {
      const hours = conditions.map((condition, i) => ({
        time: `2026-11-16T${10 + i}:00`,
        condition,
      }));
      const w = tripWeather({ ...forecast, hours }, trip, '2026-11-16T09:20')!;
      return [w.until, w.next];
    };
    expect(then('CLOUDY', 'STORM', 'STORM')).toEqual(['11:00', 'STORM']);
    expect(then('STORM', 'CLEAR', 'CLEAR')).toEqual(['11:00', 'CLEAR']);
    expect(then('CLOUDY', 'CLEAR')).toEqual(['10:00', 'CLOUDY']);
    expect(then('CLOUDY', 'STORM')).toEqual([null, null]);
  });

  it('names no time once nothing changes for the rest of the day', () => {
    const clear = { ...forecast, now: { temperature: 17, condition: 'CLEAR' as const } };
    expect(tripWeather(clear, trip, '2026-11-16T18:00')?.until).toBeNull();
  });

  it("is the first day's forecast before the trip, under that day's sun", () => {
    expect(tripWeather(forecast, trip, '2026-11-14T09:00')).toMatchObject({
      date: new Date('2026-11-15T00:00:00Z'),
      temperature: 21,
      condition: 'CLOUDY',
      until: null,
      next: null,
      sunrise: '07:11',
    });
  });

  it('is nothing after the trip, or when the first day is beyond the forecast', () => {
    expect(tripWeather(forecast, trip, '2026-11-21T09:00')).toBeNull();
    expect(
      tripWeather(forecast, { startDate: '2026-12-01', endDate: '2026-12-02' }, '2026-11-14T09:00'),
    ).toBeNull();
  });
});

describe('conditionOf', () => {
  it.each([
    [0, 'CLEAR'],
    [3, 'CLOUDY'],
    [45, 'FOG'],
    [61, 'RAIN'],
    [82, 'RAIN'],
    [75, 'SNOW'],
    [86, 'SNOW'],
    [95, 'STORM'],
  ])('reads WMO code %i as %s', (code, condition) => expect(conditionOf(code)).toBe(condition));
});

describe('pickPlace', () => {
  const texas = {
    latitude: 33.7,
    longitude: -95.6,
    country: 'United States',
    timezone: 'America/Chicago',
  };
  const france = { latitude: 48.9, longitude: 2.3, country: 'France', timezone: 'Europe/Paris' };

  it("takes the place in the trip's time zone, then in its country", () => {
    expect(pickPlace([france, texas], 'Paris, United States', 'America/Chicago')).toBe(texas);
    expect(pickPlace([texas, france], 'Paris, France', 'Europe/London')).toBe(france);
    // typed in Chicago: the zone is the organiser's own
    expect(pickPlace([texas, france], 'Paris, France', 'America/Chicago')).toBe(france);
    expect(pickPlace([france, texas], 'Paris', 'Asia/Jerusalem')).toBe(france);
    expect(pickPlace([texas], 'Paris, France', 'Europe/Paris')).toBeNull();
    expect(pickPlace([france, texas], 'Paris', 'UTC')).toBe(france);
  });
});

describe('toForecast', () => {
  const sun = (sunrise: string, sunset: string) =>
    toForecast({
      current: { temperature_2m: 0, weather_code: 0 },
      hourly: { time: [], weather_code: [] },
      daily: {
        time: ['2026-12-29'],
        weather_code: [0],
        temperature_2m_max: [0],
        sunrise: [sunrise],
        sunset: [sunset],
      },
    }).days[0];

  it('tells a day without a sunrise from one without a sunset', () => {
    expect(sun('2026-12-29T00:00', '2026-12-29T00:00')).toMatchObject({
      sunrise: '00:00',
      sunset: '00:00',
    });
    expect(sun('2026-12-29T00:00', '2026-12-30T00:00')).toMatchObject({
      sunrise: '00:00',
      sunset: '24:00',
    });
  });
});

describe('openMeteo', () => {
  const place = {
    latitude: 38.72,
    longitude: -9.13,
    country: 'Portugal',
    timezone: 'Europe/Lisbon',
  };
  const body = {
    current: { temperature_2m: 17.6, weather_code: 61 },
    hourly: { time: ['2026-11-16T09:00'], weather_code: [61] },
    daily: {
      time: ['2026-11-16'],
      weather_code: [3],
      temperature_2m_max: [19.4],
      sunrise: ['2026-11-16T07:18'],
      sunset: ['2026-11-16T17:23'],
    },
  };
  const answering = (forecastOk = () => true) =>
    vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.hostname.startsWith('geocoding')) return Response.json({ results: [place] });
      return forecastOk() ? Response.json(body) : new Response('busy', { status: 503 });
    });

  it('looks the destination up once and keeps the forecast', async () => {
    const fetchImpl = answering();
    const client = openMeteo(fetchImpl as typeof fetch);
    const first = await client.forecast('Lisbon, Portugal', 'Europe/Lisbon');
    expect(first).toEqual({
      now: { temperature: 18, condition: 'RAIN' },
      hours: [{ time: '2026-11-16T09:00', condition: 'RAIN' }],
      days: [
        { date: '2026-11-16', high: 19, condition: 'CLOUDY', sunrise: '07:18', sunset: '17:23' },
      ],
    });
    await client.forecast('Lisbon, Portugal', 'Europe/Lisbon');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[0]![0])).toContain('name=Lisbon&language=en');
    expect(String(fetchImpl.mock.calls[1]![0])).toContain(
      'latitude=38.7&longitude=-9.1&timezone=Europe%2FLisbon',
    );
  });

  it("asks in Hebrew for a Hebrew name, and doesn't keep a failure", async () => {
    let ok = false;
    const fetchImpl = answering(() => ok);
    const client = openMeteo(fetchImpl as typeof fetch);
    await expect(client.forecast('ליסבון', 'Europe/Lisbon')).rejects.toThrow('503');
    expect(String(fetchImpl.mock.calls[0]![0])).toContain('language=he');
    ok = true;
    await expect(client.forecast('ליסבון', 'Europe/Lisbon')).resolves.not.toBeNull();
  });
});

describe('demo weather (WEATHER_DRIVER=demo)', () => {
  it('rains for three hours, whatever the place', async () => {
    const demo = demoWeather(() => new Date('2026-11-16T09:20:00Z'));
    const found = await demo.forecast('Anywhere', 'Europe/Lisbon');
    expect(tripWeather(found!, trip, '2026-11-16T09:20')).toMatchObject({
      temperature: 14,
      condition: 'RAIN',
      until: '12:00',
    });
  });

  it('is refused in production', () => {
    expect(loadEnv(base).WEATHER_DRIVER).toBe('open-meteo');
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', WEATHER_DRIVER: 'demo' })).toThrow(
      /WEATHER_DRIVER=demo is for CI/,
    );
  });
});
