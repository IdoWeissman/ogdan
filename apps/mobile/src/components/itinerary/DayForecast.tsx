import { useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import {
  awaitsWeather,
  clearAtNight,
  dayWeather,
  degreesText,
  forecastLabel,
  forecastReaches,
  forecastText,
  readForecast,
  WEATHER_EVERY_MS,
  type Now,
  type TripForecast,
} from '../../lib/shared';
import { colors, font, space } from '../../theme/tokens';
import { Text } from '../Text';
import { WeatherIcon } from '../TripScene';

/** Asked for on its own, so a slow forecast never holds up the days. */
export const MobileTripForecastDocument = graphql(`
  query MobileTripForecast($id: ID!) {
    trip(id: $id) {
      id
      forecast {
        date
        low
        high
        condition
        from
        until
        atTimes
        withRain
        sunrise
        sunset
      }
    }
  }
`);

export function useTripForecast(
  trip: { id: string; startDate: string; endDate: string },
  days: { date: string }[],
  now: Now,
) {
  const skip = !forecastReaches(trip.startDate, trip.endDate, now.today);
  const { data, loading, refetch } = useQuery(MobileTripForecastDocument, {
    variables: { id: trip.id },
    skip,
    pollInterval: WEATHER_EVERY_MS,
  });
  const forecast = readForecast(data?.trip?.forecast ?? [], days, now, loading && !data);
  const { outdated } = forecast;
  useEffect(() => {
    if (outdated) refetch().catch(() => undefined);
  }, [outdated, refetch]);
  // the days do without; its failure is not the screen's
  return { forecast, refetch: async () => void (skip || (await refetch().catch(() => undefined))) };
}

/** The day's weather under its date, as on the web: "Rain until 13:00 · 12–16°". */
export function DayForecastLine({ date, forecast }: { date: string; forecast: TripForecast }) {
  const f = dayWeather(date, forecast);
  if (!f) return awaitsWeather(date, forecast) ? <View style={styles.line} /> : null;
  const { when, degrees } = forecastText(f, forecast.now);
  return (
    <View style={styles.line}>
      <WeatherIcon
        condition={f.condition}
        night={clearAtNight(f, forecast.now)}
        color={colors.accentStrong}
      />
      <Text variant="meta" color={colors.inkSecondary} style={{ flexShrink: 1 }}>
        <Text variant="meta" color={colors.inkSecondary} style={{ fontFamily: font.bold }}>
          {when}
        </Text>
        {` · ${degrees}`}
      </Text>
    </View>
  );
}

/** The day's weather in its ribbon cell: the icon and the high. */
export function RibbonForecast({ date, forecast }: { date: string; forecast: TripForecast }) {
  const f = dayWeather(date, forecast);
  return (
    <View style={styles.cell}>
      {f && (
        <>
          <WeatherIcon
            condition={f.condition}
            night={clearAtNight(f, forecast.now)}
            color={colors.accentStrong}
            size={16}
          />
          <Text variant="meta" color={colors.inkSecondary} style={{ fontFamily: font.semibold }}>
            {degreesText(f.high)}
          </Text>
        </>
      )}
    </View>
  );
}

/** ". Rain, high 16°" for the cell's name. */
export const ribbonForecastLabel = (date: string, forecast: TripForecast) => {
  const f = dayWeather(date, forecast);
  return f ? `. ${forecastLabel(f, forecast.now)}` : '';
};

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 18 },
});
