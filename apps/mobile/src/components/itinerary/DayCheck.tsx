import { Pressable, StyleSheet, View } from 'react-native';
import { useMessages } from '../../lib/language';
import { planSummaryParts } from '../../lib/shared';
import { unbroken } from '../../lib/textScale';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { AlertIcon, BulbIcon, CalendarIcon, CheckIcon, ChevronRightIcon } from '../Icons';
import { Text } from '../Text';
import type { DayPlan, Issue } from './dayPlan';
import { EDGE, ICON } from './dayRow';

/**
 * The day's plan in one row (the web's Day check, rules §2 · 03): the first thing that doesn't work,
 * in its own words, over what the day holds. Opens the day plan.
 */
export function DayCheck({
  plan,
  issues,
  showsWholeDay,
  dayName,
  onOpen,
}: {
  plan: DayPlan;
  /** What's still worth saying: nothing about what is over or out of sight. */
  issues: readonly Issue[];
  /** My plans hides none of it, so what the day adds up to is what's shown. */
  showsWholeDay: boolean;
  dayName: string;
  onOpen: () => void;
}) {
  const it = useMessages().itinerary;
  const problems = issues.filter((i) => i.blocking);
  // Problems first and named; advice only speaks when nothing is wrong, and quietly.
  const shown = problems.length ? problems : issues;
  const first = shown[0];
  if (!plan.stops.length) return null;
  // "No room left for it" says which plan it is about.
  const about = plan.stops.find((s) => s.activity.id === first?.activityId)?.activity.title;
  const note =
    first &&
    [about && `${about}:`, first.message, shown.length > 1 && it.moreIssues(shown.length - 1)]
      .filter(Boolean)
      .join(' ');
  const summary = showsWholeDay ? planSummaryParts(plan) : [];
  const bad = problems.length > 0;
  return (
    <Pressable
      testID="day-check"
      accessibilityRole="button"
      accessibilityLabel={
        note || summary.length
          ? it.plan.dayCheck(dayName, note ?? '', summary.join(' · '))
          : `${it.app.dayPlan} · ${dayName}`
      }
      onPress={onOpen}
      style={({ pressed }) => [styles.row, bad && styles.bad, pressed && { opacity: 0.7 }]}
    >
      {bad ? (
        <AlertIcon size={ICON} color={colors.attentionInk} />
      ) : first ? (
        <BulbIcon size={ICON} color={colors.inkMuted} />
      ) : !showsWholeDay ? (
        <CalendarIcon size={ICON} color={colors.accentStrong} />
      ) : (
        <CheckIcon size={ICON} color={colors.accentStrong} />
      )}
      <View style={{ flex: 1 }}>
        {note && (
          <Text
            variant="meta"
            color={bad ? colors.attentionInk : colors.inkSecondary}
            style={bad && { fontFamily: font.bold }}
          >
            {note}
          </Text>
        )}
        {/* with plans left out, nothing is claimed about the day; it's still the way in */}
        {!note && !showsWholeDay && (
          <Text variant="meta" color={colors.inkSecondary}>
            {it.app.dayPlan}
          </Text>
        )}
        {summary.length > 0 && (
          <Text variant="meta" color={bad ? colors.attentionInk : colors.inkSecondary}>
            {summary.map(unbroken).join(' · ')}
          </Text>
        )}
      </View>
      <ChevronRightIcon size={ICON} color={bad ? colors.attentionInk : colors.inkMuted} />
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
  bad: { backgroundColor: colors.tintOrange, borderColor: colors.attention },
});
