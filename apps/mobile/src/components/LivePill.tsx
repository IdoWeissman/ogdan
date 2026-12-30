import { StyleSheet, View } from 'react-native';
import { useMessages } from '../lib/language';
import { colors } from '../theme/tokens';
import { Text } from './Text';

/** "Now" and "Next" (rules §1.5), in the signal colour or, beside another one, outlined. */
export function LivePill({ state, outlined }: { state: 'now' | 'next'; outlined: boolean }) {
  const o = useMessages().overview;
  return (
    <View style={[styles.pill, outlined ? styles.next : styles.now]}>
      <Text
        variant="label"
        color={outlined ? colors.accentStrong : colors.sign}
        style={{ letterSpacing: 0 }}
      >
        {state === 'now' ? o.now : o.next}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  now: { backgroundColor: colors.signal },
  next: { borderWidth: 1, borderColor: colors.accentStrong },
});
