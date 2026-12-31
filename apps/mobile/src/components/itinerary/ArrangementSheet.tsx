import { useMutation } from '@apollo/client/react';
import { Fragment, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { failureFrom } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import {
  besidesTravel,
  type SavedTimes,
  bookedAbout,
  bookingsAmong,
  legEnds,
  orderAdvice,
  partLabel,
  suggestedAbout,
  type WeatherAdvice,
} from '../../lib/shared';
import { isLargeText, scaledWidth } from '../../lib/textScale';
import { colors, font, radius, space } from '../../theme/tokens';
import { Button } from '../Button';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { ArrangeMobileDayDocument, type DayPlan } from './dayPlan';
import type { FixedBooking } from './DayStops';
import { IssueNotes, type PlanIssue } from './IssueNotes';

/**
 * The order Arrange this day suggests (rules §2 · 03): why, each stop with its new time and the way
 * to it, and what is left to check. Nothing changes until Use this order.
 */
export function ArrangementSheet({
  dayId,
  reason,
  plan,
  bookings,
  advice,
  adviceBefore,
  group,
  onClose,
  onArranged,
}: {
  dayId: string;
  reason: string;
  plan: DayPlan;
  /** They keep their time, so the new order is read around them. */
  bookings: readonly FixedBooking[];
  /** What the forecast says against the new times. */
  advice: WeatherAdvice | null;
  /** … and against the times they have now. */
  adviceBefore: WeatherAdvice | null;
  /** More than one person on the trip: the new order is theirs too. */
  group: boolean;
  onClose: () => void;
  /** With the day's plans as they are now, for Undo. */
  onArranged: (activities: SavedTimes) => void;
}) {
  const t = useMessages().itinerary.dayPlan;
  const { fontScale } = useWindowDimensions();
  // beside large text a word like Afternoon breaks apart (§1.6)
  const large = isLargeText(fontScale);
  const [arrange, { loading }] = useMutation(ArrangeMobileDayDocument, {
    refetchQueries: 'active',
  });
  const [failed, setFailed] = useState<string | null>(null);
  const toCheck = besidesTravel(plan.issues);
  const hasParts = plan.stops.some((s) => s.activity.partOfDay);

  const { before, after } = bookingsAmong(plan.stops, bookings);
  const { via } = legEnds(
    plan.stops,
    null,
    before.map((list) => list.length > 0),
  );

  const weather = orderAdvice(plan.stops, advice, adviceBefore);

  const row = (
    key: string,
    when: string,
    title: string,
    about: string,
    notes: readonly PlanIssue[] = [],
  ) => (
    <View key={key} accessible style={!large && styles.stop}>
      <Text
        variant="strong"
        color={colors.accentStrong}
        // a part of the day is a word, which may take two lines
        numberOfLines={/\d/.test(when) ? 1 : undefined}
        style={!large && { width: scaledWidth(hasParts ? 80 : 48, fontScale) }}
      >
        {when}
      </Text>
      <View style={!large && { flex: 1 }}>
        <Text style={{ fontFamily: font.semibold }}>{title}</Text>
        {!!about && (
          <Text variant="meta" color={colors.inkMuted}>
            {about}
          </Text>
        )}
        <IssueNotes issues={notes} />
      </View>
    </View>
  );
  // one without a time has nothing to say about the order
  const bookingRows = (list: readonly FixedBooking[]) =>
    list.map((b) => b.start && row(b.key, b.start, b.title, bookedAbout(b)));

  const apply = async () => {
    setFailed(null);
    try {
      const { data } = await arrange({ variables: { dayId } });
      onArranged(data?.arrangeDay.activities ?? []);
    } catch (err) {
      setFailed(failureFrom(err, t.arrangeFailed));
    }
  };

  return (
    <Sheet
      title={t.suggested}
      onClose={onClose}
      footer={
        <View style={{ gap: space.s }}>
          {failed && (
            <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
              {failed}
            </Text>
          )}
          {group && (
            <Text variant="meta" color={colors.inkSecondary}>
              {t.forEveryone}
            </Text>
          )}
          <Button
            label={loading ? t.applying : t.useOrder}
            busy={loading}
            onPress={() => void apply()}
          />
          <Button variant="secondary" label={t.keepOrder} disabled={loading} onPress={onClose} />
        </View>
      }
    >
      <View style={styles.why}>
        <Text variant="strong" color={colors.accentDeep}>
          {reason}
        </Text>
      </View>
      <IssueNotes issues={weather.all} />
      {plan.stops.map((s, i) => (
        <Fragment key={s.activity.id}>
          {bookingRows(before[i]!)}
          {row(
            s.activity.id,
            s.activity.partOfDay ? partLabel(s.activity.partOfDay) : s.start,
            s.activity.title,
            suggestedAbout(s, i === 0, via[i] ?? null),
            weather.of(s.activity.id),
          )}
        </Fragment>
      ))}
      {bookingRows(after)}
      {toCheck.length > 0 && (
        <Text variant="meta" color={colors.inkSecondary}>
          {t.stillToCheck(toCheck.map((i) => i.message).join('; '))}
        </Text>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  why: {
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.accentTintBorder,
    backgroundColor: colors.accentTint,
    padding: space.m - 4,
  },
  stop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m - 4 },
});
