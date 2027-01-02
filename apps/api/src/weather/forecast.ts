/**
 * The weather at a trip's destination, from Open-Meteo (free, no key; the data is CC BY 4.0, so the
 * README and the privacy page name the source). The server asks, not the browser: the production CSP stays
 * same-origin and nobody's IP address is shared.
 */
import type { Env } from '../config.js';
import type { WeatherCondition } from '../graphql/__generated__/resolvers-types.js';
import { instantToLocal, toMinutes } from '../lib/time.js';

/** Local times are "YYYY-MM-DDTHH:mm" in the trip's time zone. */
export interface Forecast {
  now: { temperature: number; condition: WeatherCondition };
  hours: { time: string; condition: WeatherCondition }[];
  days: {
    date: string;
    low: number;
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
/** While Open-Meteo is down, an earlier answer is better than none for this long. */
const STALE_MAX_AGE_MS = 3 * 60 * 60_000;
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
    temperature_2m_min: number[];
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
      low: Math.round(daily.temperature_2m_min[i]!),
      high: Math.round(daily.temperature_2m_max[i]!),
      condition: conditionOf(daily.weather_code[i]!),
      ...sunTimes(daily.sunrise[i]!, daily.sunset[i]!),
    })),
  };
}

export function openMeteo(fetchImpl: typeof fetch = fetch): WeatherClient {
  const places = new Map<string, Promise<GeoResult | null>>();
  const forecasts = new Map<
    string,
    { askedAt: number; loadedAt: number; forecast: Promise<Forecast> }
  >();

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
        // today, the week ahead and a day more, for an answer kept past midnight
        forecast_days: String(DAYS_AHEAD + 2),
        current: 'temperature_2m,weather_code',
        hourly: 'weather_code',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset',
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

      const now = Date.now();
      const hit = forecasts.get(key);
      if (hit && now - hit.askedAt < FORECAST_MAX_AGE_MS) return hit.forecast;
      if (forecasts.size >= CACHE_LIMIT) forecasts.clear();
      const entry = { askedAt: now, loadedAt: now, forecast: loadForecast(found, timeZone) };
      if (hit && now - hit.loadedAt < STALE_MAX_AGE_MS)
        entry.forecast = entry.forecast.catch(() => {
          entry.loadedAt = hit.loadedAt;
          return hit.forecast;
        });
      forecasts.set(key, entry);
      entry.forecast.catch(() => forecasts.delete(key));
      return entry.forecast;
    },
  };
}

/** The demo's days after today: each looks different on the itinerary. Hours it's wet, then the sky. */
const DEMO_DAYS: {
  low: number;
  high: number;
  wet?: [WeatherCondition, number, number];
  sky: WeatherCondition;
}[] = [
  { low: 12, high: 16, sky: 'CLEAR' },
  { low: 11, high: 17, sky: 'CLOUDY' },
  { low: 10, high: 14, wet: ['STORM', 9, 14], sky: 'CLOUDY' },
  { low: 11, high: 19, sky: 'CLEAR' },
  { low: 12, high: 18, wet: ['RAIN', 16, 24], sky: 'CLEAR' },
];

/** What a plan of no set length is taken to last. */
const TYPICAL_MINUTES = 90;

/**
 * What it's like while a plan is on, or that day when it has no time. Wet when any of its hours is, as
 * the apps say it is.
 */
export function weatherDuring(
  { hours, days }: Pick<Forecast, 'hours' | 'days'>,
  date: string,
  time: string | null,
  minutes: number | null,
): WeatherCondition | null {
  const from = time ? toMinutes(time) : null;
  const during = hours.filter((h) => {
    if (from === null || !h.time.startsWith(date)) return false;
    const start = toMinutes(h.time.slice(11, 16));
    return start + 60 > from && start < from + (minutes ?? TYPICAL_MINUTES);
  });
  return (
    WET.find((wet) => during.some((h) => h.condition === wet)) ??
    (during[0] ?? days.find((d) => d.date === date))?.condition ??
    null
  );
}

/**
 * Rain that stops in three hours, wherever the trip goes (`WEATHER_DRIVER=demo`), then days that differ,
 * so CI's screenshots show the weather without calling Open-Meteo.
 */
export function demoWeather(clock: () => Date = () => new Date()): WeatherClient {
  return {
    async forecast(_destination, timeZone) {
      const start = clock().getTime();
      const local = (ms: number) => instantToLocal(new Date(ms), timeZone);
      const hour = 60 * 60_000;
      const today = Date.parse(`${local(start).slice(0, 10)}T00:00:00Z`);
      const dates = Array.from({ length: DAYS_AHEAD + 2 }, (_, i) =>
        new Date(today + i * 24 * hour).toISOString().slice(0, 10),
      );
      const demoDay = (i: number) => DEMO_DAYS[i % DEMO_DAYS.length]!;
      const now = Number(local(start).slice(11, 13));
      return {
        now: { temperature: 14, condition: 'RAIN' },
        hours: dates.flatMap((date, i) =>
          Array.from({ length: 24 }, (_, h) => {
            const { sky, wet } = demoDay(i);
            const [condition, from, until] =
              i === 0 ? (['RAIN', now, now + 3] as const) : (wet ?? [sky, 0, 24]);
            return {
              time: `${date}T${String(h).padStart(2, '0')}:00`,
              condition: h >= from && h < until ? condition : sky,
            };
          }),
        ),
        days: dates.map((date, i) => ({
          date,
          low: demoDay(i).low,
          high: demoDay(i).high,
          condition: i === 0 ? 'RAIN' : (demoDay(i).wet?.[0] ?? demoDay(i).sky),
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

/** Weather that keeps people indoors, the worst first. */
const WET: readonly WeatherCondition[] = ['STORM', 'SNOW', 'RAIN'];
/** The hours people are out: rain at 4 in the morning isn't a rainy day. */
const DAY_FROM = 7;
const DAY_UNTIL = 23;

const hourOf = (time: string) => Number(time.slice(11, 13));

/**
 * One day in a few words: the worst it gets while people are out, and when. `from` is null when it
 * starts the day (or is on now), `until` when it lasts to the end of it; when it comes and goes
 * (`atTimes`) there is neither. Today counts only what's still ahead.
 */
function dayForecast(forecast: Forecast, day: Forecast['days'][number], nowLocal: string) {
  const { date, low, high, sunrise, sunset } = day;
  const about = {
    date: new Date(`${date}T00:00:00Z`),
    low,
    high,
    sunrise,
    sunset,
    from: null,
    until: null,
    atTimes: false,
    withRain: false,
  };
  const left = forecast.hours.filter(
    ({ time }) => time.slice(0, 10) === date && time.slice(0, 13) >= nowLocal.slice(0, 13),
  );
  const out = left.filter((h) => hourOf(h.time) >= DAY_FROM && hourOf(h.time) < DAY_UNTIL);
  const hours = out.length ? out : left;
  if (!hours.length) return { ...about, condition: day.condition };

  const wetAt = hours.flatMap((h, i) => (WET.includes(h.condition) ? [i] : []));
  if (!wetAt.length) {
    // the sky it has the longest; the earlier one when two are as long
    const count = (c: WeatherCondition) => hours.filter((h) => h.condition === c).length;
    const condition = hours.reduce(
      (most, h) => (count(h.condition) > count(most) ? h.condition : most),
      hours[0]!.condition,
    );
    return { ...about, condition };
  }
  const condition = WET.find((c) => hours.some((h) => h.condition === c))!;
  const [first, last] = [wetAt[0]!, wetAt.at(-1)!];
  // a single dry hour doesn't end it; a longer break means it comes and goes
  const steady = wetAt.every((at, i) => i === 0 || at - wetAt[i - 1]! <= 2);
  // before dawn the day's first hour is still to come
  const startsLater = first > 0 || hours[0]!.time > nowLocal;
  const opensDay = first === 0 && date !== nowLocal.slice(0, 10);
  return {
    ...about,
    condition,
    from: steady && startsLater && !opensDay ? hours[first]!.time.slice(11, 16) : null,
    until: steady && last < hours.length - 1 ? hours[last + 1]!.time.slice(11, 16) : null,
    atTimes: !steady,
    withRain: condition !== 'RAIN' && hours.some((h) => h.condition === 'RAIN'),
  };
}

/** What the itinerary shows: each trip day from today on that the forecast reaches. */
export function tripForecast(
  forecast: Forecast,
  trip: { startDate: string; endDate: string },
  /** "YYYY-MM-DDTHH:mm" at the destination. */
  nowLocal: string,
) {
  const today = nowLocal.slice(0, 10);
  const last = new Date(Date.parse(`${today}T00:00:00Z`) + DAYS_AHEAD * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return forecast.days
    .filter(({ date }) => date >= today && date <= last)
    .filter(({ date }) => date >= trip.startDate && date <= trip.endDate)
    .map((day) => dayForecast(forecast, day, nowLocal));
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
    // the same words as that day on the itinerary
    condition: during ? forecast.now.condition : dayForecast(forecast, day, nowLocal).condition,
    ...(during ? change(forecast, nowLocal) : { until: null, next: null }),
    sunrise: day.sunrise,
    sunset: day.sunset,
  };
}
