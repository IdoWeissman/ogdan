/**
 * The weather at a trip's destination, from Open-Meteo (free, no key; the data is CC BY 4.0, so the
 * README and the privacy page name the source). The server asks, not the browser: the production CSP stays
 * same-origin and nobody's IP address is shared.
 */
import type { Env } from '../config.js';
import type { WeatherCondition } from '../graphql/__generated__/resolvers-types.js';
import { instantToLocal } from '../lib/time.js';

/** Local times are "YYYY-MM-DDTHH:mm" in the trip's time zone. */
export interface Forecast {
  now: { temperature: number; condition: WeatherCondition };
  hours: { time: string; condition: WeatherCondition }[];
  days: {
    date: string;
    high: number;
    condition: WeatherCondition;
    sunrise: string;
    sunset: string;
  }[];
}

export interface WeatherClient {
  /** Null when the destination can't be found on the map. */
  forecast(destination: string, timeZone: string): Promise<Forecast | null>;
}

const GEOCODING = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const TIMEOUT_MS = 3000;
const FORECAST_MAX_AGE_MS = 30 * 60_000;
const CACHE_LIMIT = 500;
/** Today and the week ahead: a forecast further out isn't worth showing. */
export const DAYS_AHEAD = 7;

/** WMO weather interpretation codes, as Open-Meteo sends them. */
export function conditionOf(code: number): WeatherCondition {
  if (code <= 1) return 'CLEAR';
  if (code <= 3) return 'CLOUDY';
  if (code <= 48) return 'FOG';
  if (code >= 95) return 'STORM';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'SNOW';
  return 'RAIN';
}

interface GeoResult {
  latitude: number;
  longitude: number;
  country?: string;
  timezone?: string;
}

interface ForecastBody {
  current: { temperature_2m: number; weather_code: number };
  hourly: { time: string[]; weather_code: number[] };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    sunrise: string[];
    sunset: string[];
  };
}

/** The result that fits the trip: many places share a name, but not a time zone and a country. */
export function pickPlace(results: GeoResult[], destination: string, timeZone: string) {
  if (timeZone === 'UTC') return results[0] ?? null;
  const country = (r: GeoResult) =>
    !!r.country && destination.toLowerCase().includes(r.country.toLowerCase());
  const near = results.filter((r) => r.timezone === timeZone);
  // A typed destination keeps the organiser's own time zone, so a country that's named counts for
  // more. A bare name is the best known place of that name.
  return (
    near.find(country) ??
    results.find(country) ??
    near[0] ??
    (destination.includes(',') ? null : results[0]) ??
    null
  );
}

/**
 * "07:20" from "2026-11-16T07:20". Where the sun doesn't set, Open-Meteo gives midnight to midnight
 * (kept as "00:00" to "24:00"); where it doesn't rise, the same midnight twice.
 */
function sunTimes(rise: string, set: string) {
  const [sunrise, sunset] = [rise.slice(11, 16), set.slice(11, 16)];
  const allDay = sunrise === sunset && set > rise;
  return { sunrise, sunset: allDay ? '24:00' : sunset };
}

export function toForecast(body: ForecastBody): Forecast {
  const { current, hourly, daily } = body;
  return {
    now: {
      temperature: Math.round(current.temperature_2m),
      condition: conditionOf(current.weather_code),
    },
    hours: hourly.time.map((time, i) => ({
      time,
      condition: conditionOf(hourly.weather_code[i]!),
    })),
    days: daily.time.map((date, i) => ({
      date,
      high: Math.round(daily.temperature_2m_max[i]!),
      condition: conditionOf(daily.weather_code[i]!),
      ...sunTimes(daily.sunrise[i]!, daily.sunset[i]!),
    })),
  };
}

export function openMeteo(fetchImpl: typeof fetch = fetch): WeatherClient {
  const places = new Map<string, Promise<GeoResult | null>>();
  const forecasts = new Map<string, { at: number; forecast: Promise<Forecast> }>();

  const getJson = async (url: string, params: Record<string, string>) => {
    const res = await fetchImpl(`${url}?${new URLSearchParams(params)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}`);
    return res.json();
  };

  const findPlace = async (destination: string, timeZone: string) => {
    // "Lisbon, Portugal" and "Lisbon & Porto" search for "Lisbon": the API matches one name.
    const name = destination
      .split(/,|&|\+|\/|\band\b/i)[0]!
      .trim()
      .slice(0, 60);
    if (name.length < 2) return null;
    const language = /[\u0590-\u05FF]/.test(name) ? 'he' : 'en';
    const body = (await getJson(GEOCODING, { name, language, count: '10', format: 'json' })) as {
      results?: GeoResult[];
    };
    return pickPlace(body.results ?? [], destination, timeZone);
  };

  const loadForecast = async (place: GeoResult, timeZone: string) =>
    toForecast(
      (await getJson(FORECAST, {
        // about 10 km: plenty for a forecast, and neighbours share an answer
        latitude: place.latitude.toFixed(1),
        longitude: place.longitude.toFixed(1),
        timezone: timeZone,
        forecast_days: String(DAYS_AHEAD + 1),
        current: 'temperature_2m,weather_code',
        hourly: 'weather_code',
        daily: 'weather_code,temperature_2m_max,sunrise,sunset',
      })) as ForecastBody,
    );

  return {
    async forecast(destination, timeZone) {
      const key = `${destination.trim().toLowerCase()}|${timeZone}`;
      let place = places.get(key);
      if (!place) {
        if (places.size >= CACHE_LIMIT) places.clear();
        place = findPlace(destination, timeZone);
        places.set(key, place);
        place.catch(() => places.delete(key)); // don't keep failures
      }
      const found = await place;
      if (!found) return null;

      const hit = forecasts.get(key);
      if (hit && Date.now() - hit.at < FORECAST_MAX_AGE_MS) return hit.forecast;
      if (forecasts.size >= CACHE_LIMIT) forecasts.clear();
      const forecast = loadForecast(found, timeZone);
      forecasts.set(key, { at: Date.now(), forecast });
      forecast.catch(() => forecasts.delete(key));
      return forecast;
    },
  };
}

/**
 * Rain that stops in three hours, wherever the trip goes (`WEATHER_DRIVER=demo`), so CI's screenshots
 * show the weather line and the rain without calling Open-Meteo.
 */
export function demoWeather(now: () => Date = () => new Date()): WeatherClient {
  return {
    async forecast(_destination, timeZone) {
      const start = now().getTime();
      const local = (ms: number) => instantToLocal(new Date(ms), timeZone);
      const hour = 60 * 60_000;
      return {
        now: { temperature: 14, condition: 'RAIN' },
        hours: Array.from({ length: 24 }, (_, i) => ({
          time: `${local(start + i * hour).slice(0, 13)}:00`,
          condition: i < 3 ? 'RAIN' : 'CLEAR',
        })),
        days: Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => ({
          date: local(start + i * 24 * hour).slice(0, 10),
          high: 16,
          condition: 'RAIN',
          sunrise: '07:30',
          sunset: '18:00',
        })),
      };
    },
  };
}

export function weatherFromEnv(
  env: Partial<Pick<Env, 'WEATHER_DRIVER'>>,
  fetchImpl?: typeof fetch,
): WeatherClient {
  return env.WEATHER_DRIVER === 'demo' ? demoWeather() : openMeteo(fetchImpl);
}

/**
 * When the weather stops being what it is now, and what comes then: the first hour later today that starts at least two
 * hours of something else. A single odd hour isn't worth a mention.
 */
function change(forecast: Forecast, nowLocal: string) {
  const today = forecast.hours.filter((h) => h.time.slice(0, 10) === nowLocal.slice(0, 10));
  const later = today.filter((h) => h.time > nowLocal);
  const other = (i: number) => later[i]!.condition !== forecast.now.condition;
  const dry = (i: number) => ['CLEAR', 'CLOUDY'].includes(later[i]!.condition);
  const lasts = (i: number) =>
    later[i]!.condition === later[i + 1]!.condition || (dry(i) && dry(i + 1));
  const i = later.findIndex((_, n) => n + 1 < later.length && other(n) && other(n + 1) && lasts(n));
  if (i < 0) return { until: null, next: null };
  return { until: later[i]!.time.slice(11, 16), next: later[i]!.condition };
}

/** What the overview shows: the weather now during the trip, the first day's before it. */
export function tripWeather(
  forecast: Forecast,
  trip: { startDate: string; endDate: string },
  /** "YYYY-MM-DDTHH:mm" at the destination. */
  nowLocal: string,
) {
  const today = nowLocal.slice(0, 10);
  if (today > trip.endDate) return null;
  const during = today >= trip.startDate;
  const day = forecast.days.find((d) => d.date === (during ? today : trip.startDate));
  if (!day) return null;
  return {
    date: new Date(`${day.date}T00:00:00Z`),
    temperature: during ? forecast.now.temperature : day.high,
    condition: during ? forecast.now.condition : day.condition,
    ...(during ? change(forecast, nowLocal) : { until: null, next: null }),
    sunrise: day.sunrise,
    sunset: day.sunset,
  };
}
