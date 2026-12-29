import type { TripWeatherQuery } from '../gql/graphql';
import { formatDay } from './format';
import { messagesFor } from './i18n/messages';
import type { Light } from './scenes';

type TripWeather = NonNullable<NonNullable<TripWeatherQuery['trip']>['weather']>;
export type Weather = Pick<TripWeather, 'date' | 'temperature' | 'condition' | 'until'>;

/** Ask again while a page stays open; the API keeps a forecast for as long. */
export const WEATHER_EVERY_MS = 30 * 60_000;

/**
 * "14° · Rain until 15:00" during the trip, "Sun, Nov 15: 21° · Cloudy" before it. `today` is
 * "YYYY-MM-DD" at the destination.
 */
export function weatherText(w: Weather, today: string, light: Light): string {
  const t = messagesFor().overview.weather;
  const forecast = w.date.slice(0, 10) > today;
  // "Sunny" after dark is wrong; a forecast is about the day.
  const condition =
    w.condition === 'CLEAR' && light === 'night' && !forecast
      ? t.clearNight
      : t.condition[w.condition];
  if (forecast) return t.forecast(formatDay(w.date), w.temperature, condition);
  return w.until ? t.until(w.temperature, condition, w.until) : t.now(w.temperature, condition);
}
