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

/** A late forecast adds lines to cards on screen, so it waits until nobody is about to press one. */
const STILL_MS = 500;
/** … but not for ever. */
const AT_MOST_MS = 4_000;
const BUSY = ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'scroll', 'keydown'] as const;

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
  const answered = !loading || !!data;
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (answered) return;
    const timer = setTimeout(() => setLate(true), LATE_MS);
    return () => clearTimeout(timer);
  }, [answered]);
  useEffect(() => {
    if (!late || !answered) return;
    const show = () => setLate(false);
    const atMost = setTimeout(show, AT_MOST_MS);
    let still = setTimeout(show, STILL_MS);
    const busy = () => {
      clearTimeout(still);
      still = setTimeout(show, STILL_MS);
    };
    for (const event of BUSY)
      window.addEventListener(event, busy, { capture: true, passive: true });
    return () => {
      clearTimeout(atMost);
      clearTimeout(still);
      for (const event of BUSY) window.removeEventListener(event, busy, { capture: true });
    };
  }, [late, answered]);
  const waiting = !answered || late;
  // kept between renders: the board's notes are worked out from it.
  const forecast = useMemo(
    () =>
      readForecast((!waiting && data?.trip?.forecast) || [], trip, { today, time }, waiting, late),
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
