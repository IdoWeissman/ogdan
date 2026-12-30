import { Pressable, StyleSheet, View } from 'react-native';
import { useMessages } from '../../lib/language';
import { planSummaryParts } from '../../lib/shared';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { AlertIcon, BulbIcon, CheckIcon, ChevronRightIcon } from '../Icons';
import { Text } from '../Text';
import type { DayPlan, Issue } from './dayPlan';

/** "09:30–17:10" and "40 min travel" never break inside; the line wraps between them. */
const whole = (part: string) => part.replaceAll(' ', '\u00a0');

/**
 * The day's plan in one row (the web's Day check, rules §2 · 03): the first thing that doesn't work,
 * in its own words, over what the day holds. Opens the day plan.
 */
export function DayCheck({
  plan,
  issues,
  whole: isWhole,
  dayName,
  onOpen,
}: {
  plan: DayPlan;
  /** What's still worth saying: nothing about what is over or out of sight. */
  issues: readonly Issue[];
  /** My plans hides none of it, so what the day adds up to is what's shown. */
  whole: boolean;
  dayName: string;
  onOpen: () => void;
}) {
  const it = useMessages().itinerary;
  const problems = issues.filter((i) => i.blocking);
  // Problems first and named; advice only speaks when nothing is wrong, and quietly.
  const shown = problems.length ? problems : issues;
  const first = shown[0];
  if (!plan.stops.length || (!first && !isWhole)) return null;
  // "No room left for it" says which plan it is about.
  const about = plan.stops.find((s) => s.activity.id === first?.activityId)?.activity.title;
  const note =
    first &&
    [about && `${about}:`, first.message, shown.length > 1 && it.moreIssues(shown.length - 1)]
      .filter(Boolean)
      .join(' ');
  const summary = isWhole ? planSummaryParts(plan) : [];
  const bad = problems.length > 0;
  return (
    <Pressable
      testID="day-check"
      accessibilityRole="button"
      accessibilityLabel={it.plan.dayCheck(dayName, note ?? '', summary.join(' · '))}
      onPress={onOpen}
      style={({ pressed }) => [styles.row, bad && styles.bad, pressed && { opacity: 0.7 }]}
    >
      {bad ? (
        <AlertIcon size={16} color={colors.attentionInk} />
      ) : first ? (
        <BulbIcon size={16} color={colors.inkMuted} />
      ) : (
        <CheckIcon size={16} color={colors.accentStrong} />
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
        {summary.length > 0 && (
          <Text variant="meta" color={bad ? colors.attentionInk : colors.inkSecondary}>
            {summary.map(whole).join(' · ')}
          </Text>
        )}
      </View>
      <ChevronRightIcon size={16} color={bad ? colors.attentionInk : colors.inkMuted} />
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
    paddingHorizontal: space.s - 1,
    paddingVertical: space.s,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bad: { backgroundColor: colors.tintOrange, borderColor: colors.attention },
});
