import type { TripWeatherQuery } from '../gql/graphql';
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
  // an isolate, so the minus stays in front of the number in Hebrew too
  const degrees = w.temperature < 0 ? `\u2066−${-w.temperature}°\u2069` : `${w.temperature}°`;
  if (forecast) return t.forecast(formatDay(w.date), degrees, condition);
  // a page left open is up to half an hour behind the forecast: a time that has passed says nothing
  if (!w.until || !w.next || w.until <= time) return t.now(degrees, condition);
  if (BAD.includes(w.condition) && !BAD.includes(w.next))
    return t.until(degrees, condition, w.until);
  const next =
    w.next === 'CLEAR' && lightAt(w.until, w) === 'night' ? t.clearNightLater : t.later[w.next];
  return t.then(degrees, condition, next, w.until);
}
