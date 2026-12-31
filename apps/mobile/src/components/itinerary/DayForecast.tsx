import { useQuery } from '@apollo/client/react';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { graphql } from '../../gql';
import {
  dayIcon,
  dayNote,
  dayOption,
  dayReached,
  dayWeather,
  degreesText,
  forecastLabel,
  forecastReaches,
  forecastText,
  LATE_MS,
  readForecast,
  WEATHER_EVERY_MS,
  type Now,
  type TripForecast,
} from '../../lib/shared';
import { inAppDirection, linePart } from '../../lib/format';
import type { PickerOption } from '../../lib/pickers';
import { isLargeText, scaledWidth } from '../../lib/textScale';
import { colors, font, lineHeight, space } from '../../theme/tokens';
import { CalendarIcon } from '../Icons';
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
  trip: { id: string; startDate: string; endDate: string; destination: string },
  now: Now,
) {
  const skip = !forecastReaches(trip.startDate, trip.endDate, now.today);
  const { data, loading, refetch } = useQuery(MobileTripForecastDocument, {
    variables: { id: trip.id },
    skip,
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
  const forecast = readForecast(data?.trip?.forecast ?? [], trip, now, waiting, late);
  const { outdated } = forecast;
  const askedOn = useRef(now.today);
  useEffect(() => {
    // after midnight it reaches a day further
    if (!outdated && askedOn.current === now.today) return;
    askedOn.current = now.today;
    refetch().catch(() => undefined);
  }, [outdated, now.today, refetch]);
  // the days do without; its failure is not the screen's
  return { forecast, refetch: async () => void (skip || (await refetch().catch(() => undefined))) };
}

/** The room its text takes at the phone's text size, kept while there is none. */
function useRoom(lines: number) {
  const { fontScale } = useWindowDimensions();
  return { minHeight: lines * scaledWidth(lineHeight.meta, fontScale) };
}

/** The day's weather under its date, as on the web: "Rain until 13:00 · 12–16°", or why it has none. */
export function DayForecastLine({
  date,
  forecast,
  named = false,
}: {
  date: string;
  forecast: TripForecast;
  /** Says where the forecast is for. */
  named?: boolean;
}) {
  const large = isLargeText(useWindowDimensions().fontScale);
  // large text: the degrees get a line of their own, not a dot left at the end of the first
  const room = useRoom(large ? 2 : 1);
  const f = dayWeather(date, forecast);
  if (!f) {
    const note = dayNote(date, forecast);
    if (!note && !dayReached(date, forecast)) return null;
    return (
      <View style={[styles.line, room]}>
        {note && (
          <Text variant="meta" color={colors.inkMuted} style={{ flexShrink: 1 }}>
            {note}
          </Text>
        )}
      </View>
    );
  }
  const { when, degrees } = forecastText(f, forecast.now);
  return (
    <View style={[styles.line, room]}>
      <WeatherIcon {...dayIcon(f, forecast.now)} color={colors.accentStrong} />
      <Text variant="meta" color={colors.inkSecondary} style={{ flexShrink: 1 }}>
        {named && `${inAppDirection(linePart(forecast.place))} · `}
        <Text variant="meta" color={colors.inkSecondary} style={{ fontFamily: font.bold }}>
          {when}
        </Text>
        {`${large ? '\n' : ' · '}${degrees}`}
      </Text>
    </View>
  );
}

/** The day's weather in its ribbon cell: the icon and the high. */
export function RibbonForecast({ date, forecast }: { date: string; forecast: TripForecast }) {
  const room = useRoom(1);
  const f = dayWeather(date, forecast);
  return (
    <View style={[styles.cell, room]}>
      {f && (
        <>
          <WeatherIcon {...dayIcon(f, forecast.now)} color={colors.accentStrong} size={16} />
          <Text variant="meta" color={colors.inkSecondary} style={{ fontFamily: font.semibold }}>
            {degreesText(f.high)}
          </Text>
        </>
      )}
    </View>
  );
}

/** Days to move to, each with its forecast, so the dry ones can be told apart. */
export const withForecast = (
  options: PickerOption[],
  days: readonly { id: string; date: string }[],
  forecast: TripForecast,
): PickerOption[] =>
  options.map((o) => {
    const date = days.find((d) => d.id === o.value)?.date;
    const says = date && dayOption(date, forecast);
    if (!says) return o;
    return {
      ...o,
      detail: says.detail,
      detailIcon: says.icon ? (
        <WeatherIcon {...says.icon} color={colors.accentStrong} size={16} />
      ) : (
        <CalendarIcon color={colors.inkMuted} size={16} />
      ),
    };
  });

/** ". Rain until 13:00, high 16°" for the cell's name. */
export const ribbonForecastLabel = (date: string, forecast: TripForecast) => {
  const label = forecastLabel(date, forecast);
  return label ? `. ${label}` : '';
};

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
