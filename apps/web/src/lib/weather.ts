import type { TripForecastQuery, TripWeatherQuery } from '../gql/graphql';
import { formatDay } from './format';
import { getLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';
import { hourPassed, PART_OF_DAY, type PartOfDay } from './partOfDay';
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

/** How long a forecast on its way is waited for in silence. */
export const LATE_MS = 1000;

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
  /** Asked for so long ago (`LATE_MS`) that the days say so. */
  late: boolean;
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
  late = false,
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
    late: loading && late,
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
export function dayNote(date: string, { byDay, loading, late, now }: TripForecast) {
  const t = messagesFor().overview.weather.day;
  const day = dayKey(date);
  if (day < now.today || byDay.has(day)) return null;
  if (day > lastReached(now.today)) return t.comes(formatDay(daysFrom(day, -DAYS_AHEAD)));
  if (loading) return late ? t.checking : null;
  return t.none;
}

/**
 * The same on the board, where the days stand side by side: in short, and the line under the ribbon
 * speaks for the days further ahead.
 */
export function boardNote(date: string, forecast: TripForecast) {
  const note = dayReached(date, forecast) ? dayNote(date, forecast) : null;
  return note && !forecast.loading ? messagesFor().overview.weather.day.noneShort : note;
}

/** This day can have a forecast: its line keeps its room. */
export const dayReached = (date: string, { now }: TripForecast) =>
  forecastReaches(date, date, now.today);

/** It should have a forecast and has none (yet): nobody can say that the day is fine. */
export const dayUnknown = (date: string, forecast: TripForecast) =>
  dayReached(date, forecast) && !dayWeather(date, forecast);

/** Its forecast is about to come: worth a moment's wait, so the day plan doesn't move under a tap. */
export const daySoon = (date: string, forecast: TripForecast) =>
  forecast.loading && !forecast.late && dayReached(date, forecast);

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

/**
 * For a list of days: "Rain until 13:00 · 16°" with its icon, or without one why it has none. It keeps
 * its line while the forecast is on its way, so no day moves under a tap when it comes.
 */
export function dayOption(date: string, forecast: TripForecast) {
  const f = dayWeather(date, forecast);
  if (f)
    return {
      detail: `${forecastText(f, forecast.now).when} · ${degreesText(f.high)}`,
      icon: dayIcon(f, forecast.now),
    };
  if (!dayReached(date, forecast)) return null;
  const t = messagesFor().overview.weather.day;
  return { detail: forecast.loading ? t.checking : t.noneShort, icon: null };
}

/**
 * Rain all day, or at times: it says the same about every plan, so none of them has a note
 * (`weatherAdvice`), and the day itself says it. Null once all of today's plans have begun.
 */
export function rainyDay(
  date: string,
  stops: readonly Pick<TimedStop, 'activity' | 'start'>[],
  forecast: TripForecast,
): string | null {
  const f = dayWeather(date, forecast);
  const { now } = forecast;
  if (f?.condition !== 'RAIN' || (!f.atTimes && (f.from || f.until))) return null;
  if (
    dayKey(date) === now.today &&
    stops.every(({ activity, start }) =>
      hourPassed(
        { startTime: activity.partOfDay ? null : start, partOfDay: activity.partOfDay },
        now.time,
      ),
    )
  )
    return null;
  return forecastText(f, now).when;
}

/**
 * What the forecast says for one plan, also when it's the same for the whole day; null when that's dry
 * or not known. Rain without hours has no note on a plan (`rainyDay`), but whoever looks for something
 * else to do then wants to know.
 */
export function weatherFor(
  id: string,
  date: string,
  stops: readonly TimedStop[],
  forecast: TripForecast,
): { condition: DayWeather['condition']; message: string } | null {
  const own = stops.filter((s) => s.activity.id === id);
  if (!own.length) return null;
  const advice = weatherAdvice(date, own, forecast);
  const note = advice?.plans.get(id);
  if (advice && note) return { condition: advice.condition, message: note };
  const rain = rainyDay(date, own, forecast);
  return rain ? { condition: 'RAIN', message: rain } : null;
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
  /** By plan, what it says there: "Storms expected at this time", "Rain expected around 18:00". */
  plans: ReadonlyMap<string, string>;
  /** For one that a new order puts there: "Moves into the storms". */
  movesInto: string;
  /** Over that order: "Moves Pastéis de Belém into the storms". */
  movesPlans: (plans: string) => string;
}

interface TimedStop {
  activity: { id: string; title: string; booking?: unknown; partOfDay?: PartOfDay | null };
  start: string;
  end: string;
}

/** One by its title, more as "3 activities". */
const whatPlans = (stops: readonly TimedStop[]) =>
  stops.length === 1
    ? isolated(stops[0]!.activity.title)
    : messagesFor().itinerary.activities(stops.length);

/**
 * What the forecast says against a day's plans, or null. It is advice, never a problem: Ogdan doesn't
 * know what is indoors. Plans that have begun are left alone, and so is rain without hours: it says
 * the same about every plan, and moving one wouldn't help. One for a part of the day is read at the
 * time the day plan fits it in at, and as a whole when the weather lasts for all of that part.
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
  const t = messagesFor().overview.weather.day;
  const condition = conditionText(f, now);
  const when = f.atTimes ? t.atTimes(condition) : condition;
  const meets = ({ start, end }: TimedStop) => {
    if (isToday && start <= now.time) return false;
    // past midnight, or no length at all
    const over = end < start ? '24:00' : end;
    return start < until && (over > from || start >= from);
  };
  const said = (stop: TimedStop) => {
    const atThisTime = f.atTimes ? when : t.expected(condition);
    const around = f.atTimes ? when : t.expectedAround(condition, stop.start);
    if (!stop.activity.partOfDay) return meets(stop) ? atThisTime : null;
    const part = PART_OF_DAY[stop.activity.partOfDay];
    // its start is only where it fits, so that passing doesn't mean it began
    if (isToday && now.time >= part.until) return null;
    const left = isToday && now.time > part.from ? now.time : part.from;
    if (from <= max(left, hhmm(DAY_HOURS[0])) && until >= min(part.until, hhmm(DAY_HOURS[1])))
      return atThisTime;
    // some of it stays dry, but not where it fits
    const fits = stop.start >= part.sort && stop.start < part.until;
    return fits && meets(stop) ? around : null;
  };
  const plans = new Map<string, string>();
  const hit = stops.filter((stop) => {
    const note = said(stop);
    if (note) plans.set(stop.activity.id, note);
    return !!note;
  });
  if (!hit.length) return null;
  return {
    condition: f.condition,
    day: t.during(when, forecast.place, whatPlans(hit)),
    plans,
    movesInto: t.movesInto(condition),
    movesPlans: (plans) => t.movesPlans(condition, plans),
  };
}

/** The advice as a note on one of the plans it is about, beside what the day plan noticed. */
export function adviceNotes(advice: WeatherAdvice | null, activityId: string) {
  const message = advice?.plans.get(activityId);
  return advice && message ? [weatherNote(advice, message, activityId)] : [];
}

const weatherNote = (
  { condition }: Pick<WeatherAdvice, 'condition'>,
  message: string,
  activityId: string | null = null,
) => ({ message, activityId, blocking: false, weather: condition });

/**
 * The advice on a suggested order of the stops a day has now: on each plan, saying which ones the new
 * times put in the weather, and over the order too; once over the order when all that's still ahead
 * was in it anyway.
 */
export function orderAdvice(
  date: string | undefined,
  suggested: readonly TimedStop[],
  current: readonly TimedStop[],
  forecast: TripForecast,
) {
  const { now } = forecast;
  const advice = date ? weatherAdvice(date, suggested, forecast) : null;
  if (!date || !advice) return { all: [], of: () => [] };
  // one that has begun was in it too, though nobody says so any more
  const before = weatherAdvice(date, current, { ...forecast, now: { ...now, time: '00:00' } });
  const wasIn = ({ activity }: TimedStop) => !!before?.plans.has(activity.id);
  const ahead = suggested.filter((s) => dayKey(date) !== now.today || s.start > now.time);
  const once = ahead.length > 1 && ahead.every((s) => advice.plans.has(s.activity.id) && wasIn(s));
  const into = suggested.filter((s) => advice.plans.has(s.activity.id) && !wasIn(s));
  return {
    all: once
      ? [weatherNote(advice, advice.day)]
      : into.length
        ? [weatherNote(advice, advice.movesPlans(whatPlans(into)))]
        : [],
    of(stop: TimedStop) {
      const { id } = stop.activity;
      const message = advice.plans.get(id);
      if (!message || once) return [];
      return [weatherNote(advice, wasIn(stop) ? message : advice.movesInto, id)];
    },
  };
}

/** On `n` backups, which share their plan's time: "Rain expected at this time, so check that the backup is indoors". */
export const backupNotes = <T extends { message: string; weather?: DayWeather['condition'] }>(
  notes: readonly T[] | undefined,
  n: number,
) =>
  (notes ?? []).flatMap((note) =>
    note.weather
      ? [{ ...note, message: messagesFor().overview.weather.day.backupsToo(note.message, n) }]
      : [],
  );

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
