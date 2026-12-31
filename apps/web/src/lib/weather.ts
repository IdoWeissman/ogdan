import type { TripForecastQuery, TripWeatherQuery } from '../gql/graphql';
import { formatDay } from './format';
import { getLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';
import { PART_OF_DAY, type PartOfDay } from './partOfDay';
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

const daysFrom = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const lastReached = (today: string) => daysFrom(today, DAYS_AHEAD);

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
  /** Asked for and not here yet. */
  loading: boolean;
  /**
   * Some of the trip's days can have a forecast. Known from the dates alone, like `ends`, so their
   * room is there before the answer is, and stays when none comes.
   */
  reaches: boolean;
  /** Why the last days, or all of them, have none yet. */
  ends: string | null;
  /** Today's rain, snow or storms ended since it was asked for: time to ask again. */
  outdated: boolean;
  /** Where it is for: "Lisbon". */
  place: string;
}

export function readForecast(
  forecast: readonly DayWeather[],
  trip: { startDate: string; endDate: string; destination: string },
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
    reaches: forecastReaches(trip.startDate, trip.endDate, now.today),
    ends: ends(trip, now.today),
    outdated: !!until && until <= now.time,
    place: forecastPlace(trip.destination),
  };
}

function ends(trip: { startDate: string; endDate: string }, today: string) {
  const t = messagesFor().overview.weather.day;
  const last = lastReached(today);
  if (dayKey(trip.endDate) <= last) return null;
  return dayKey(trip.startDate) <= last ? t.ends(formatDay(last)) : t.notYet;
}

export const dayWeather = (date: string, forecast: TripForecast) =>
  forecast.byDay.get(dayKey(date));

/** Why a day has no weather under its date: when it comes, or that none could be had. */
export function dayNote(date: string, { byDay, loading, now }: TripForecast) {
  const t = messagesFor().overview.weather.day;
  const day = dayKey(date);
  if (day < now.today || byDay.has(day)) return null;
  if (day > lastReached(now.today)) return t.comes(formatDay(daysFrom(day, -DAYS_AHEAD)));
  return loading ? null : t.none;
}

/**
 * The same on the board, where the days stand side by side: in short, and the line under the ribbon
 * speaks for the days further ahead.
 */
export const boardNote = (date: string, forecast: TripForecast) =>
  dayReached(date, forecast) && dayNote(date, forecast)
    ? messagesFor().overview.weather.day.noneShort
    : null;

/** This day can have a forecast: its line keeps its room. */
export const dayReached = (date: string, { now }: TripForecast) =>
  forecastReaches(date, date, now.today);

/** Its forecast is on the way: too early to say that the day is fine. */
export const dayAwaited = (date: string, forecast: TripForecast) =>
  forecast.loading && dayReached(date, forecast);

/** After dark today a clear sky is a moon, not a sun; before dawn the day is still ahead. */
const clearAtNight = (f: DayWeather, now: Now) => f.condition === 'CLEAR' && afterDark(f, now);

const afterDark = (f: DayWeather, now: Now) =>
  dayKey(f.date) === now.today && now.time >= '12:00' && lightAt(now.time, f) === 'night';

/** The hours that name a day, as in apps/api/src/weather/forecast.ts. */
const DAY_HOURS = [7, 23] as const;

/** It is raining, as far as the day's own hours say. */
const underWay = (f: DayWeather, now: Now) =>
  dayKey(f.date) === now.today &&
  !f.atTimes &&
  (f.from ?? hhmm(DAY_HOURS[0])) <= now.time &&
  now.time < (f.until ?? hhmm(DAY_HOURS[1]));

/**
 * Rain that leaves at least half of the day dry, today half of what's left of it; never after dark
 * or while it rains, when a sun would be wrong.
 */
function showers(f: DayWeather, now: Now) {
  if (f.condition !== 'RAIN' || afterDark(f, now) || underWay(f, now)) return false;
  const hour = (time: string | null | undefined, otherwise: number) =>
    time ? Number(time.slice(0, 2)) : otherwise;
  const [morning, last] = DAY_HOURS;
  const first = dayKey(f.date) === now.today ? Math.max(morning, hour(now.time, morning)) : morning;
  return f.atTimes || hour(f.until, last) - hour(f.from, first) <= (last - first) / 2;
}

/** What `WeatherIcon` draws for a day. */
export const dayIcon = (f: DayWeather, now: Now) => ({
  condition: f.condition,
  night: clearAtNight(f, now),
  showers: showers(f, now),
});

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

const hhmm = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
const max = (a: string, b: string) => (a > b ? a : b);
const min = (a: string, b: string) => (a < b ? a : b);

/** A name of its own direction inside a Hebrew line. */
const isolated = (name: string) => (getLocale() === 'he' ? `\u2068${name}\u2069` : name);

/** Rain, snow or storms over some of a day's plans. */
export interface WeatherAdvice {
  /** Its icon, in place of other advice's bulb. */
  condition: DayWeather['condition'];
  /** For the day: "Storms in Lisbon during Walk to Boca do Inferno", "… during 3 activities". */
  day: string;
  /** For each of those plans: "Storms expected at this time". */
  plan: string;
  planIds: ReadonlySet<string>;
}

interface TimedStop {
  activity: { id: string; title: string; booking?: unknown; partOfDay?: PartOfDay | null };
  start: string;
  end: string;
}

/**
 * What the forecast says against a day's plans, or null. It is advice, never a problem: Ogdan doesn't
 * know what is indoors. Plans that have begun and bookings, whose time is fixed, are left alone, and
 * so is rain without hours: it says the same about every plan, and moving one wouldn't help. One for
 * a part of the day can wait until it's over, unless it lasts for all of that part.
 */
export function weatherAdvice(
  date: string,
  stops: readonly TimedStop[],
  forecast: TripForecast,
): WeatherAdvice | null {
  const f = dayWeather(date, forecast);
  const { now } = forecast;
  if (!f || !['RAIN', 'STORM', 'SNOW'].includes(f.condition)) return null;
  if (f.condition === 'RAIN' && (f.atTimes || (!f.from && !f.until))) return null;
  const [from, until] = [f.from ?? hhmm(DAY_HOURS[0]), f.until ?? hhmm(DAY_HOURS[1])];
  const isToday = dayKey(date) === now.today;
  const hit = stops.filter(({ activity, start, end }) => {
    if (activity.booking) return false;
    if (activity.partOfDay) {
      const part = PART_OF_DAY[activity.partOfDay];
      // its start is only where it fits, so that passing doesn't mean it began
      if (isToday && now.time >= part.until) return false;
      const left = isToday && now.time > part.from ? now.time : part.from;
      return from <= max(left, hhmm(DAY_HOURS[0])) && until >= min(part.until, hhmm(DAY_HOURS[1]));
    }
    if (isToday && start <= now.time) return false;
    // past midnight, or no length at all
    const over = end < start ? '24:00' : end;
    return start < until && (over > from || start >= from);
  });
  if (!hit.length) return null;
  const t = messagesFor().overview.weather.day;
  const condition = conditionText(f, now);
  const when = f.atTimes ? t.atTimes(condition) : condition;
  const what =
    hit.length === 1
      ? isolated(hit[0]!.activity.title)
      : messagesFor().itinerary.activities(hit.length);
  return {
    condition: f.condition,
    day: t.during(when, forecast.place, what),
    plan: f.atTimes ? when : t.expected(condition),
    planIds: new Set(hit.map((s) => s.activity.id)),
  };
}

/** The advice as a note on one of the plans it is about, beside what the day plan noticed. */
export const adviceNotes = (advice: WeatherAdvice | null, activityId: string) =>
  advice?.planIds.has(activityId)
    ? [{ message: advice.plan, activityId, blocking: false, weather: advice.condition }]
    : [];

/** "Lisbon" of "Lisbon, Portugal" or "Lisbon & Porto": the one place apps/api/src/weather looks up. */
export const forecastPlace = (destination: string) =>
  destination.split(/,|&|\+|\/|\band\b/i)[0]!.trim();

/**
 * A ribbon cell's weather for a screen reader: "Rain until 13:00, high 16°", or why it has none. On a
 * trip that no forecast reaches yet it says nothing.
 */
export function forecastLabel(date: string, forecast: TripForecast) {
  const f = dayWeather(date, forecast);
  if (!f) return forecast.reaches ? dayNote(date, forecast) : null;
  const { when } = forecastText(f, forecast.now);
  return messagesFor().overview.weather.day.label(when, degreesText(f.high));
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
