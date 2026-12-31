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

const signed = (n: number) => (n < 0 ? `−${-n}` : `${n}`);

/** "14°"; an isolate below zero, so the minus stays in front of the number in Hebrew too. */
export const degreesText = (n: number) => (n < 0 ? `\u2066${signed(n)}°\u2069` : `${n}°`);

/** "12–16°", "−3° to 2°" below zero; an isolate, so the low comes first in Hebrew too. */
function rangeText(low: number, high: number) {
  if (low === high) return degreesText(high);
  if (low < 0) return messagesFor().overview.weather.day.range(degreesText(low), degreesText(high));
  return `\u2066${low}–${high}°\u2069`;
}

/** How far ahead the API's forecast reaches. */
const DAYS_AHEAD = 7;

/** Some of these days can have a forecast: worth asking for one, and keeping its room. */
export function forecastReaches(dates: string[], today: string): boolean {
  const last = new Date(Date.parse(`${today}T00:00:00Z`) + DAYS_AHEAD * 86_400_000);
  const until = last.toISOString().slice(0, 10);
  return dates.some((d) => d.slice(0, 10) >= today && d.slice(0, 10) <= until);
}

type ForecastDay = NonNullable<TripForecastQuery['trip']>['forecast'][number];
export type DayWeather = Pick<
  ForecastDay,
  'date' | 'low' | 'high' | 'condition' | 'from' | 'until' | 'sunrise' | 'sunset'
>;

/** The forecast by day ("2026-11-16"), without days that ended while the page was open. */
export const forecastByDay = (forecast: readonly DayWeather[], today: string) =>
  new Map(
    forecast.filter((f) => f.date.slice(0, 10) >= today).map((f) => [f.date.slice(0, 10), f]),
  );

/** After dark today a clear sky is a moon, not a sun. `now` is at the destination. */
export const clearAtNight = (f: DayWeather, now: { today: string; time: string }) =>
  f.condition === 'CLEAR' && f.date.slice(0, 10) === now.today && lightAt(now.time, f) === 'night';

/** The day in words: "Rain until 13:00" (its icon is beside it) and "12–16°". */
export function forecastText(f: DayWeather, now: { today: string; time: string }) {
  const t = messagesFor().overview.weather;
  const isToday = f.date.slice(0, 10) === now.today;
  const condition = clearAtNight(f, now) ? t.clearNight : t.condition[f.condition];
  // what has started, or ended since the page asked, isn't news any more
  const from = isToday && f.from && f.from <= now.time ? null : f.from;
  const until = isToday && f.until && f.until <= now.time ? null : f.until;
  const when = from
    ? until
      ? t.day.between(condition, `\u2066${from}–${until}\u2069`)
      : t.day.from(condition, from)
    : until
      ? t.day.until(condition, until)
      : condition;
  return { when, degrees: rangeText(f.low, f.high) };
}

/** A ribbon cell's weather for a screen reader: "Rain, high 16°". */
export const forecastLabel = (f: DayWeather, now: { today: string; time: string }) => {
  const t = messagesFor().overview.weather;
  return t.day.label(
    clearAtNight(f, now) ? t.clearNight : t.condition[f.condition],
    degreesText(f.high),
  );
};

/** Why the last days have no weather yet; null when they all do, or none does. */
export function forecastEnds(days: { date: string }[], byDay: Map<string, DayWeather>) {
  const last = [...byDay.values()].at(-1);
  if (!last || !days.some((d) => d.date.slice(0, 10) > last.date.slice(0, 10))) return null;
  return messagesFor().overview.weather.day.ends(formatDay(last.date));
}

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
