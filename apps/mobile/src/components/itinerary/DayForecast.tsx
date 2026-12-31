import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import {
  clearAtNight,
  degreesText,
  forecastByDay,
  forecastEnds,
  forecastLabel,
  forecastReaches,
  forecastText,
  WEATHER_EVERY_MS,
  type DayWeather,
} from '../../lib/shared';
import { colors, font } from '../../theme/tokens';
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
        sunrise
        sunset
      }
    }
  }
`);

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
) {
  const skip = !forecastReaches(
    days.map((d) => d.date),
    today,
  );
  const { data, loading, refetch } = useQuery(MobileTripForecastDocument, {
    variables: { id: tripId },
    skip,
    pollInterval: WEATHER_EVERY_MS,
  });
  const list = data?.trip?.forecast;
  const byDay = useMemo(() => forecastByDay(list ?? [], today), [list, today]);
  const forecast: TripForecast = {
    byDay,
    now: { today, time },
    loading: loading && !data,
    ends: forecastEnds(days, byDay),
  };
  // the days do without; its failure is not the screen's
  return { forecast, refetch: async () => void (skip || (await refetch().catch(() => undefined))) };
}

/** The day's weather under its date, as on the web: "Rain until 13:00 · 12–16°". */
export function DayForecastLine({ date, forecast }: { date: string; forecast: TripForecast }) {
  const f = forecast.byDay.get(date.slice(0, 10));
  if (!f)
    return forecast.loading && forecastReaches([date], forecast.now.today) ? (
      <View style={styles.line} />
    ) : null;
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
  const f = forecast.byDay.get(date.slice(0, 10));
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
  const f = forecast.byDay.get(date.slice(0, 10));
  return f ? `. ${forecastLabel(f, forecast.now)}` : '';
};

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 18 },
});
