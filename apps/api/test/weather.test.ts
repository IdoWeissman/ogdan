import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/config.js';
import type { WeatherCondition } from '../src/graphql/__generated__/resolvers-types.js';
import {
  conditionOf,
  demoWeather,
  openMeteo,
  pickPlace,
  toForecast,
  tripForecast,
  tripWeather,
  type Forecast,
  weatherDuring,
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
    low: 10 + i,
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

describe('tripForecast', () => {
  const days = (now: string, dates = trip) =>
    tripForecast(forecast, dates, now).map((d) => d.date.toISOString().slice(0, 10));
  /** Nov 16 with these conditions from `start` on, clear around them. */
  const on16 = (start: number, conditions: WeatherCondition[], now = '2026-11-15T09:20') => {
    const hours = forecast.hours.map(({ time }, h) => ({
      time,
      condition: conditions[h - start] ?? 'CLEAR',
    }));
    const day = tripForecast({ ...forecast, hours }, trip, now).at(-1)!;
    return [
      `${day.condition}${day.withRain ? ' + RAIN' : ''}${day.atTimes ? ', at times' : ''}`,
      day.from,
      day.until,
    ];
  };
  const times = (n: number, c: WeatherCondition) => Array.from({ length: n }, () => c);

  it('has the trip days from today on that the forecast reaches', () => {
    // no further than a week, though a day more is kept for after midnight
    expect(days('2026-11-08T09:20')).toEqual(['2026-11-15']);
    expect(days('2026-11-14T09:00')).toEqual(['2026-11-15', '2026-11-16']);
    expect(days('2026-11-16T09:00')).toEqual(['2026-11-16']);
    expect(days('2026-11-14T09:00', { startDate: '2026-11-10', endDate: '2026-11-14' })).toEqual([
      '2026-11-14',
    ]);
    expect(days('2026-11-14T09:00', { startDate: '2026-11-17', endDate: '2026-11-18' })).toEqual(
      [],
    );
  });

  it('carries the low, the high and the sun, and the day as a whole without its hours', () => {
    expect(tripForecast(forecast, trip, '2026-11-14T09:00')[0]).toEqual({
      date: new Date('2026-11-15T00:00:00Z'),
      low: 11,
      high: 21,
      condition: 'CLOUDY',
      from: null,
      until: null,
      atTimes: false,
      withRain: false,
      sunrise: '07:11',
      sunset: '17:21',
    });
  });

  it('says when the bad weather is', () => {
    expect(on16(14, times(4, 'RAIN'))).toEqual(['RAIN', '14:00', '18:00']);
    expect(on16(5, times(8, 'RAIN'))).toEqual(['RAIN', null, '13:00']);
    expect(on16(15, times(9, 'RAIN'))).toEqual(['RAIN', '15:00', null]);
    expect(on16(0, times(24, 'SNOW'))).toEqual(['SNOW', null, null]);
  });

  it('is named by the worst of it, over a single dry hour', () => {
    expect(on16(9, ['RAIN', 'STORM', 'CLEAR', 'RAIN'])).toEqual(['STORM + RAIN', '09:00', '13:00']);
    expect(on16(9, ['STORM', 'STORM'])).toEqual(['STORM', '09:00', '11:00']);
  });

  it('names no time when it comes and goes', () => {
    expect(on16(9, ['RAIN', 'CLEAR', 'CLEAR', 'RAIN'])).toEqual(['RAIN, at times', null, null]);
  });

  it('before dawn has the rain still to come', () => {
    expect(on16(7, times(3, 'RAIN'), '2026-11-16T02:00')).toEqual(['RAIN', '07:00', '10:00']);
    expect(on16(7, times(3, 'RAIN'), '2026-11-16T07:30')).toEqual(['RAIN', null, '10:00']);
  });

  it("isn't a rainy day for rain at night", () => {
    expect(on16(1, times(5, 'RAIN'))).toEqual(['CLEAR', null, null]);
  });

  it('on a dry day is the sky it has the longest', () => {
    expect(on16(7, times(3, 'FOG'))).toEqual(['CLEAR', null, null]);
    expect(on16(10, times(9, 'CLOUDY'))).toEqual(['CLOUDY', null, null]);
  });

  it("today counts only what's still ahead", () => {
    const morning = times(4, 'RAIN');
    expect(on16(8, morning, '2026-11-16T09:20')).toEqual(['RAIN', null, '12:00']);
    expect(on16(8, morning, '2026-11-16T12:05')).toEqual(['CLEAR', null, null]);
    expect(on16(23, ['RAIN'], '2026-11-16T23:10')).toEqual(['RAIN', null, null]);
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
        temperature_2m_min: [0],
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
      temperature_2m_min: [11.6],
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
        {
          date: '2026-11-16',
          low: 12,
          high: 19,
          condition: 'CLOUDY',
          sunrise: '07:18',
          sunset: '17:23',
        },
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

describe('openMeteo during an outage', () => {
  afterEach(() => void vi.useRealTimers());

  it('serves the earlier forecast for three hours, then fails', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-16T09:00:00Z') });
    let up = true;
    const client = openMeteo((async (input: string | URL | Request) => {
      if (String(input).includes('geocoding'))
        return Response.json({
          results: [{ latitude: 1, longitude: 1, timezone: 'Europe/Lisbon' }],
        });
      if (!up) return new Response('busy', { status: 503 });
      return Response.json({
        current: { temperature_2m: 10, weather_code: 0 },
        hourly: { time: [], weather_code: [] },
        daily: {
          time: [],
          weather_code: [],
          temperature_2m_max: [],
          temperature_2m_min: [],
          sunrise: [],
          sunset: [],
        },
      });
    }) as typeof fetch);
    const ask = () => client.forecast('Lisbon', 'Europe/Lisbon');
    const first = await ask();
    up = false;
    for (const minutes of [40, 40, 40, 40]) {
      vi.advanceTimersByTime(minutes * 60_000);
      await expect(ask()).resolves.toEqual(first);
    }
    vi.advanceTimersByTime(40 * 60_000);
    await expect(ask()).rejects.toThrow('503');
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
    expect(
      tripForecast(found!, trip, '2026-11-16T09:20').map((d) => [d.condition, d.from, d.until]),
    ).toEqual([
      ['RAIN', null, '12:00'],
      ['CLOUDY', null, null],
      ['STORM', '09:00', '14:00'],
      ['CLEAR', null, null],
      ['RAIN', '16:00', null],
    ]);
  });

  it('is refused in production', () => {
    expect(loadEnv(base).WEATHER_DRIVER).toBe('open-meteo');
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', WEATHER_DRIVER: 'demo' })).toThrow(
      /WEATHER_DRIVER=demo is for CI/,
    );
  });
});

describe('weatherDuring', () => {
  const date = '2027-01-05';
  const day = {
    date,
    low: 10,
    high: 14,
    condition: 'RAIN' as const,
    sunrise: '07:30',
    sunset: '18:00',
  };
  const hours = Array.from({ length: 24 }, (_, h) => ({
    time: `${date}T${String(h).padStart(2, '0')}:00`,
    condition: h >= 12 && h < 14 ? ('RAIN' as const) : ('CLOUDY' as const),
  }));
  it.each([
    ['rain that starts before it ends counts', '11:00', 120, 'RAIN'],
    ['so does rain it starts in', '13:30', 60, 'RAIN'],
    ['rain that starts as it ends does not', '10:00', 120, 'CLOUDY'],
    ['one of no set length takes a while', '11:00', null, 'RAIN'],
    ['without a time it is the day', null, 60, 'RAIN'],
  ])('%s', (_what, time, minutes, expected) => {
    expect(weatherDuring({ hours, days: [day] }, date, time, minutes)).toBe(expected);
  });
  it('knows nothing of a day without a forecast', () => {
    expect(weatherDuring({ hours, days: [day] }, '2027-01-06', '11:00', 60)).toBeNull();
  });
});
