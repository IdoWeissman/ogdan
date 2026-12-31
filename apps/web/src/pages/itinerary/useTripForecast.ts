import { useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import {
  dayWeather,
  forecastLabel,
  forecastReaches,
  readForecast,
  WEATHER_EVERY_MS,
  type Now,
  type TripForecast,
} from '../../lib/weather';
import { TripForecastDocument } from './queries';

export function useTripForecast(
  trip: { id: string; startDate: string; endDate: string },
  days: { date: string }[],
  now: Now,
): TripForecast {
  const { data, loading, refetch } = useQuery(TripForecastDocument, {
    variables: { id: trip.id },
    skip: !forecastReaches(trip.startDate, trip.endDate, now.today),
    fetchPolicy: 'cache-and-network',
    pollInterval: WEATHER_EVERY_MS,
  });
  const forecast = readForecast(data?.trip?.forecast ?? [], days, now, loading && !data);
  const { outdated } = forecast;
  useEffect(() => {
    if (outdated) refetch().catch(() => undefined);
  }, [outdated, refetch]);
  return forecast;
}

/** " Rain, high 16°." at the end of the cell's name. */
export const ribbonForecastLabel = (date: string, forecast: TripForecast) => {
  const f = dayWeather(date, forecast);
  return f ? ` ${forecastLabel(f, forecast.now)}.` : '';
};
