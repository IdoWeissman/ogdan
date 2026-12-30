import { Pressable, StyleSheet } from 'react-native';
import { useMessages } from '../../lib/language';
import { colors, radius, TOUCH } from '../../theme/tokens';
import { PlusIcon } from '../Icons';

/** The + beside a screen's title that adds a plan (rules M1–M4 · App Itinerary). */
export function AddPlanButton({ testID, onPress }: { testID?: string; onPress: () => void }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={useMessages().itinerary.app.addPlan}
      onPress={onPress}
      style={({ pressed }) => [styles.add, pressed && { backgroundColor: colors.signRaised }]}
    >
      <PlusIcon size={20} color={colors.surface} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  add: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.sign,
  },
});
