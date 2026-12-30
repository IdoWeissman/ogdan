import { Pressable, StyleSheet } from 'react-native';
import { useMessages } from '../../lib/language';
import { colors, font, space, TOUCH } from '../../theme/tokens';
import { ChevronDownIcon, ChevronUpIcon } from '../Icons';
import { Text } from '../Text';

/** "3 done earlier": what's over today, folded away until it's asked for (rules M1–M4). */
export function DoneFold({
  count,
  open,
  onToggle,
}: {
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onToggle}
      style={styles.fold}
    >
      <Text variant="ui" color={colors.inkSecondary} style={styles.text}>
        {useMessages().itinerary.doneEarlier(count)}
      </Text>
      <Chevron size={18} color={colors.inkSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fold: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
    paddingHorizontal: space.m,
  },
  text: { fontFamily: font.semibold, flex: 1 },
});
