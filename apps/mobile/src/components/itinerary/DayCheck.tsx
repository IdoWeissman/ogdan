import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useMessages } from '../../lib/language';
import { inAppDirection, linePart } from '../../lib/format';
import { dayCheckNote, planSummaryParts, type WeatherAdvice } from '../../lib/shared';
import { isLargeText, scaledWidth, unbroken } from '../../lib/textScale';
import { colors, font, lineHeight, radius, space, TOUCH } from '../../theme/tokens';
import { AlertIcon, BulbIcon, CalendarIcon, CheckIcon, ChevronRightIcon } from '../Icons';
import { Skeleton } from '../States';
import { Text } from '../Text';
import { WeatherIcon } from '../TripScene';
import type { DayPlan, Issue } from './dayPlan';
import { EDGE, ICON } from './dayRow';

/**
 * The day's plan in one row (the web's Day check, rules §2 · 03): its name, over the first thing that
 * doesn't work in its own words, else advice (the weather's first), else what the day holds. Opens
 * the day plan, which says all of it.
 */
export function DayCheck({
  plan,
  issues,
  advice,
  rain,
  unknown,
  showsWholeDay,
  dayName,
  onOpen,
}: {
  plan: DayPlan;
  /** What's still worth saying: nothing about what is over or out of sight. */
  issues: readonly Issue[];
  /** What the forecast says against its plans. */
  advice: WeatherAdvice | null;
  /** Rain that no plan of its own is told about (`rainyDay`). */
  rain: string | null;
  /** There is no forecast, or not yet: no check mark, which would say that all is fine. */
  unknown: boolean;
  /** My plans hides none of it, so what the day adds up to is what's shown. */
  showsWholeDay: boolean;
  dayName: string;
  onOpen: () => void;
}) {
  const it = useMessages().itinerary;
  const large = isLargeText(useWindowDimensions().fontScale);
  const room = useThreeLines();
  if (!plan.stops.length) return null;
  const { bad, message, about, more, weather } = dayCheckNote(plan.stops, issues, advice);
  const note = message && [about && `${linePart(about)}:`, message].filter(Boolean).join(' ');
  const ink = bad ? colors.attentionInk : colors.inkSecondary;
  const summary = [
    ...(rain && !note ? [rain] : []),
    ...(showsWholeDay ? planSummaryParts(plan) : []),
  ];
  return (
    <Pressable
      testID="day-check"
      accessibilityRole="button"
      accessibilityLabel={
        note || summary.length
          ? it.plan.dayCheck(dayName, [note, more].filter(Boolean).join(' '), summary.join(' · '))
          : `${it.app.dayPlan} · ${dayName}`
      }
      onPress={onOpen}
      style={({ pressed }) => [styles.row, room, bad && styles.bad, pressed && { opacity: 0.7 }]}
    >
      {bad ? (
        <AlertIcon size={ICON} color={colors.attentionInk} />
      ) : weather ? (
        <WeatherIcon condition={weather} night={false} size={ICON} color={colors.accentStrong} />
      ) : message ? (
        <BulbIcon size={ICON} color={colors.inkMuted} />
      ) : rain ? (
        <WeatherIcon condition="RAIN" night={false} size={ICON} color={colors.accentStrong} />
      ) : !showsWholeDay || unknown ? (
        <CalendarIcon size={ICON} color={colors.accentStrong} />
      ) : (
        <CheckIcon size={ICON} color={colors.accentStrong} />
      )}
      <View style={{ flex: 1 }}>
        <Text variant="meta" color={bad ? ink : colors.accentStrong}>
          <Text
            variant="meta"
            color={bad ? ink : colors.accentStrong}
            style={{ fontFamily: font.bold }}
          >
            {it.app.dayPlan}
          </Text>
          {more && ` · ${more}`}
        </Text>
        {note ? (
          <Text
            variant="meta"
            color={ink}
            numberOfLines={large ? undefined : 2}
            style={bad && { fontFamily: font.bold }}
          >
            {inAppDirection(note)}
          </Text>
        ) : (
          summary.length > 0 && (
            <Text variant="meta" color={ink}>
              {summary.map(unbroken).join(' · ')}
            </Text>
          )
        )}
      </View>
      <ChevronRightIcon size={ICON} color={bad ? colors.attentionInk : colors.inkMuted} />
    </Pressable>
  );
}

/** "Day plan" over two lines, whatever they say: nothing below moves when the plans or the forecast come. */
function useThreeLines() {
  const { fontScale } = useWindowDimensions();
  return { minHeight: 3 * scaledWidth(lineHeight.meta, fontScale) + 2 * space.s + 2 };
}

/** Its room while the plans load. */
export function DayCheckLoading() {
  return <Skeleton style={{ ...styles.loading, ...useThreeLines() }} />;
}

/** In its place when it didn't load, so a failure never reads as a day without problems. */
export function DayCheckFailed({ onRetry }: { onRetry: () => void }) {
  const msgs = useMessages();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onRetry}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <AlertIcon size={ICON} color={colors.inkMuted} />
      <Text variant="meta" color={colors.inkSecondary} style={{ flex: 1 }}>
        {msgs.itinerary.app.checkFailed}
      </Text>
      <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
        {msgs.common.tryAgain}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    marginHorizontal: space.m,
    marginBottom: space.s,
    paddingHorizontal: EDGE,
    paddingVertical: space.s,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  loading: { marginHorizontal: space.m, marginBottom: space.s },
  bad: { backgroundColor: colors.tintOrange, borderColor: colors.attention },
});
