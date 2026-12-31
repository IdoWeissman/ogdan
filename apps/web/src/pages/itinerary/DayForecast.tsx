import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import {
  clearAtNight,
  forecastByDay,
  forecastEnds,
  forecastLabel,
  forecastReaches,
  forecastText,
  degreesText,
  WEATHER_EVERY_MS,
  type DayWeather,
} from '../../lib/weather';
import { WeatherIcon } from '../overview/TripScene';
import { TripForecastDocument } from './queries';

/** The forecast of the trip's days, and the destination's clock it is read against. */
export interface TripForecast {
  byDay: Map<string, DayWeather>;
  now: { today: string; time: string };
  /** Asked for and not here yet: keep its room, so nothing moves when it comes. */
  loading: boolean;
  /** Why the last days have none yet. */
  ends: string | null;
}

export function useTripForecast(
  tripId: string,
  days: { date: string }[],
  today: string,
  time: string,
): TripForecast {
  const { data, loading } = useQuery(TripForecastDocument, {
    variables: { id: tripId },
    skip: !forecastReaches(
      days.map((d) => d.date),
      today,
    ),
    fetchPolicy: 'cache-and-network',
    pollInterval: WEATHER_EVERY_MS,
  });
  const forecast = data?.trip?.forecast;
  const byDay = useMemo(() => forecastByDay(forecast ?? [], today), [forecast, today]);
  return {
    byDay,
    now: { today, time },
    loading: loading && !data,
    ends: forecastEnds(days, byDay),
  };
}

/** The day's weather under its date (rules §2 · 03 Forecast): "Rain until 13:00 · 12–16°". */
export function DayForecastLine({ date, forecast }: { date: string; forecast: TripForecast }) {
  const f = forecast.byDay.get(date.slice(0, 10));
  if (!f)
    return forecast.loading && forecastReaches([date], forecast.now.today) ? (
      <div className="h-5" />
    ) : null;
  const { when, degrees } = forecastText(f, forecast.now);
  return (
    <p className="flex min-h-5 items-center gap-1.5 text-meta text-ink-secondary">
      <span className="flex text-accent-strong">
        <WeatherIcon condition={f.condition} night={clearAtNight(f, forecast.now)} />
      </span>
      <span>
        <span className="font-bold">{when}</span> · <span className="figures">{degrees}</span>
      </span>
    </p>
  );
}

/** The day's weather in its ribbon cell: the icon and the high. */
export function RibbonForecast({ date, forecast }: { date: string; forecast: TripForecast }) {
  const f = forecast.byDay.get(date.slice(0, 10));
  return (
    <span aria-hidden="true" className="flex h-4 items-center gap-1 text-accent-strong">
      {f && (
        <>
          <WeatherIcon condition={f.condition} night={clearAtNight(f, forecast.now)} size={16} />
          <span className="text-meta leading-none font-semibold text-ink-secondary figures">
            {degreesText(f.high)}
          </span>
        </>
      )}
    </span>
  );
}

/** ". Rain, high 16°" for the cell's name. */
export const ribbonForecastLabel = (date: string, forecast: TripForecast) => {
  const f = forecast.byDay.get(date.slice(0, 10));
  return f ? ` ${forecastLabel(f, forecast.now)}.` : '';
};
