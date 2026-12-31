import { useQuery } from '@apollo/client/react';
import { useEffect, useRef } from 'react';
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
  now: Now,
): TripForecast {
  const { data, loading, refetch } = useQuery(TripForecastDocument, {
    variables: { id: trip.id },
    skip: !forecastReaches(trip.startDate, trip.endDate, now.today),
    fetchPolicy: 'cache-and-network',
    pollInterval: WEATHER_EVERY_MS,
  });
  const forecast = readForecast(data?.trip?.forecast ?? [], trip, now, loading && !data);
  const { outdated } = forecast;
  const askedOn = useRef(now.today);
  useEffect(() => {
    // after midnight it reaches a day further
    if (!outdated && askedOn.current === now.today) return;
    askedOn.current = now.today;
    refetch().catch(() => undefined);
  }, [outdated, now.today, refetch]);
  return forecast;
}

/** " Rain until 13:00, high 16°." at the end of the cell's name. */
export const ribbonForecastLabel = (date: string, forecast: TripForecast) => {
  const f = dayWeather(date, forecast);
  return f ? ` ${forecastLabel(f, forecast.now)}.` : '';
};
