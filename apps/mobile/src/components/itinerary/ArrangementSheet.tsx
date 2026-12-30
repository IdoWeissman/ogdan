import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { legText, partLabel } from '../../lib/shared';
import { isLargeText, scaledWidth } from '../../lib/textScale';
import { colors, font, radius, space } from '../../theme/tokens';
import { Button } from '../Button';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { ArrangeMobileDayDocument, type DayPlan } from './dayPlan';

/**
 * The order Arrange this day suggests (rules §2 · 03): why, each stop with its new time and the way
 * to it, and what is left to check. Nothing changes until Use this order.
 */
export function ArrangementSheet({
  dayId,
  reason,
  plan,
  onClose,
  onArranged,
}: {
  dayId: string;
  reason: string;
  plan: DayPlan;
  onClose: () => void;
  onArranged: () => void;
}) {
  const t = useMessages().itinerary.dayPlan;
  const { fontScale } = useWindowDimensions();
  // beside large text a word like Afternoon breaks apart (§1.6)
  const large = isLargeText(fontScale);
  const [arrange, { loading }] = useMutation(ArrangeMobileDayDocument, {
    refetchQueries: 'active',
  });
  const [failed, setFailed] = useState<string | null>(null);
  const hasParts = plan.stops.some((s) => s.activity.partOfDay);

  const apply = async () => {
    setFailed(null);
    try {
      await arrange({ variables: { dayId } });
      onArranged();
    } catch (err) {
      setFailed(messageFromError(err, t.arrangeFailed));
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
      {plan.stops.map((s, i) => (
        <View key={s.activity.id} accessible style={!large && styles.stop}>
          <Text
            variant="strong"
            color={colors.accentStrong}
            numberOfLines={s.activity.partOfDay ? undefined : 1}
            style={!large && { width: scaledWidth(hasParts ? 80 : 48, fontScale) }}
          >
            {s.activity.partOfDay ? partLabel(s.activity.partOfDay) : s.start}
          </Text>
          <View style={!large && { flex: 1 }}>
            <Text style={{ fontFamily: font.semibold }}>{s.activity.title}</Text>
            {s.travel && (
              <Text variant="meta" color={colors.inkMuted}>
                {legText(s.travel)}
                {i === 0 ? t.fromStay : ''}
              </Text>
            )}
          </View>
        </View>
      ))}
      {plan.issues.length > 0 && (
        <Text variant="meta" color={colors.inkSecondary}>
          {t.stillToCheck(plan.issues.map((i) => i.message).join('; '))}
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
