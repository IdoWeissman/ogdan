import type { TripForecastQuery, TripWeatherQuery } from '../gql/graphql';
import { formatDay } from './format';
import { messagesFor } from './i18n/messages';
import { lightAt, type Light } from './scenes';

type TripWeather = NonNullable<NonNullable<TripWeatherQuery['trip']>['weather']>;
export type Weather = Pick<
  TripWeather,
  'date' | 'temperature' | 'condition' | 'until' | 'next' | 'sunrise' | 'sunset'
>;

/** Weather people wait for the end of. */
const BAD: readonly Weather['condition'][] = ['RAIN', 'STORM', 'SNOW', 'FOG'];

/** Ask again while a page stays open; the API keeps a forecast for as long. */
export const WEATHER_EVERY_MS = 30 * 60_000;

/** "14°"; an isolate below zero, so the minus stays in front of the number in Hebrew too. */
export const degreesText = (n: number) => (n < 0 ? `\u2066−${-n}°\u2069` : `${n}°`);

/** "12–16°", "−3° to 2°" below zero; an isolate, so the low comes first in Hebrew too. */
function rangeText(low: number, high: number) {
  if (low === high) return degreesText(high);
  if (low < 0) return messagesFor().overview.weather.day.range(degreesText(low), degreesText(high));
  return `\u2066${low}–${high}°\u2069`;
}

/** How far ahead the forecast reaches: DAYS_AHEAD in apps/api/src/weather/forecast.ts. */
const DAYS_AHEAD = 7;

const dayKey = (date: string) => date.slice(0, 10);

/** The clock at the destination: "2026-11-16" and "09:20". */
export interface Now {
  today: string;
  time: string;
}

const lastReached = (today: string) =>
  new Date(Date.parse(`${today}T00:00:00Z`) + DAYS_AHEAD * 86_400_000).toISOString().slice(0, 10);

/** Some of these days can have a forecast: worth asking for one, and keeping its room. */
export const forecastReaches = (from: string, to: string, today: string) =>
  dayKey(to) >= today && dayKey(from) <= lastReached(today);

type ForecastDay = NonNullable<TripForecastQuery['trip']>['forecast'][number];
export type DayWeather = Omit<ForecastDay, '__typename'>;

/** The forecast of the trip's days, read against the destination's clock. */
export interface TripForecast {
  /** By day ("2026-11-16"). */
  byDay: Map<string, DayWeather>;
  now: Now;
  /** Asked for and not here yet: keep its room, so nothing moves when it comes. */
  loading: boolean;
  /** Why the last days, or all of them, have none yet. */
  ends: string | null;
  /** Today's rain, snow or storms ended since it was asked for: time to ask again. */
  outdated: boolean;
}

export function readForecast(
  forecast: readonly DayWeather[],
  days: { date: string }[],
  now: Now,
  loading: boolean,
): TripForecast {
  // without days that ended while the page was open
  const byDay = new Map(
    forecast.filter((f) => dayKey(f.date) >= now.today).map((f) => [dayKey(f.date), f]),
  );
  const until = byDay.get(now.today)?.until;
  return {
    byDay,
    now,
    loading,
    ends: ends(days, byDay, now),
    outdated: !!until && until <= now.time,
  };
}

function ends(days: { date: string }[], byDay: Map<string, DayWeather>, { today }: Now) {
  const t = messagesFor().overview.weather.day;
  const last = [...byDay.values()].at(-1);
  if (last) return days.some((d) => d.date > last.date) ? t.ends(formatDay(last.date)) : null;
  // none reached: say so before the trip, not when the forecast couldn't be had
  return days[0] && dayKey(days[0].date) > lastReached(today) ? t.notYet : null;
}

export const dayWeather = (date: string, forecast: TripForecast) =>
  forecast.byDay.get(dayKey(date));

/** This day's weather may be on its way. */
export const awaitsWeather = (date: string, { loading, now }: TripForecast) =>
  loading && forecastReaches(date, date, now.today);

/** After dark today a clear sky is a moon, not a sun; before dawn the day is still ahead. */
export const clearAtNight = (f: DayWeather, now: Now) =>
  f.condition === 'CLEAR' &&
  dayKey(f.date) === now.today &&
  now.time >= '12:00' &&
  lightAt(now.time, f) === 'night';

function conditionText(f: DayWeather, now: Now) {
  const t = messagesFor().overview.weather;
  if (f.withRain && f.condition === 'STORM') return t.day.rainAndStorms;
  if (f.withRain && f.condition === 'SNOW') return t.day.rainAndSnow;
  return clearAtNight(f, now) ? t.clearNight : t.condition[f.condition];
}

/** The day in words: "Rain until 13:00" (its icon is beside it) and "12–16°". */
export function forecastText(f: DayWeather, now: Now) {
  const t = messagesFor().overview.weather.day;
  const condition = conditionText(f, now);
  // today, a time that has passed isn't news any more
  const ahead = (time: string | null | undefined) =>
    time && (dayKey(f.date) !== now.today || time > now.time) ? time : null;
  const [from, until] = [ahead(f.from), ahead(f.until)];
  const when = () => {
    if (f.atTimes) return t.atTimes(condition);
    if (from && until) return t.between(condition, `\u2066${from}–${until}\u2069`);
    if (from) return t.from(condition, from);
    return until ? t.until(condition, until) : condition;
  };
  return { when: when(), degrees: rangeText(f.low, f.high) };
}

/** A ribbon cell's weather for a screen reader: "Rain, high 16°". */
export const forecastLabel = (f: DayWeather, now: Now) =>
  messagesFor().overview.weather.day.label(conditionText(f, now), degreesText(f.high));

/**
 * "14° · Rain until 15:00" or "18° · Sunny, rain from 15:00" during the trip, "Sun, Nov 15: 21° ·
 * Cloudy" before it. `today` is "YYYY-MM-DD" and `time` "HH:MM", both at the destination.
 */
export function weatherText(w: Weather, today: string, time: string, light: Light): string {
  const t = messagesFor().overview.weather;
  const forecast = w.date.slice(0, 10) > today;
  // "Sunny" after dark is wrong; a forecast is about the day.
  const condition =
    w.condition === 'CLEAR' && light === 'night' && !forecast
      ? t.clearNight
      : t.condition[w.condition];
  const degrees = degreesText(w.temperature);
  if (forecast) return t.forecast(formatDay(w.date), degrees, condition);
  // a page left open is up to half an hour behind the forecast: a time that has passed says nothing
  if (!w.until || !w.next || w.until <= time) return t.now(degrees, condition);
  if (BAD.includes(w.condition) && !BAD.includes(w.next))
    return t.until(degrees, condition, w.until);
  const next =
    w.next === 'CLEAR' && lightAt(w.until, w) === 'night' ? t.clearNightLater : t.later[w.next];
  return t.then(degrees, condition, next, w.until);
}
