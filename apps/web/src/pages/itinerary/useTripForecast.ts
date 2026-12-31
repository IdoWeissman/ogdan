import { useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  forecastLabel,
  forecastReaches,
  LATE_MS,
  readForecast,
  WEATHER_EVERY_MS,
  type Now,
  type TripForecast,
} from '../../lib/weather';
import { TripForecastDocument } from './queries';

export function useTripForecast(
  trip: { id: string; startDate: string; endDate: string; destination: string },
  { today, time }: Now,
): TripForecast {
  const { data, loading, refetch } = useQuery(TripForecastDocument, {
    variables: { id: trip.id },
    skip: !forecastReaches(trip.startDate, trip.endDate, today),
    fetchPolicy: 'cache-and-network',
    pollInterval: WEATHER_EVERY_MS,
  });
  const waiting = loading && !data;
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setLate(true), LATE_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [waiting]);
  // kept between renders: the board's notes are worked out from it.
  const forecast = useMemo(
    () => readForecast(data?.trip?.forecast ?? [], trip, { today, time }, waiting, late),
    [data, trip, today, time, waiting, late],
  );
  const { outdated } = forecast;
  const askedOn = useRef(today);
  useEffect(() => {
    // after midnight it reaches a day further
    if (!outdated && askedOn.current === today) return;
    askedOn.current = today;
    refetch().catch(() => undefined);
  }, [outdated, today, refetch]);
  return forecast;
}

/** " Rain until 13:00, high 16°." at the end of the cell's name. */
export const ribbonForecastLabel = (date: string, forecast: TripForecast) => {
  const label = forecastLabel(date, forecast);
  return label ? ` ${label}.` : '';
};
