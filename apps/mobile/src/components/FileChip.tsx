import { StyleSheet, View } from 'react-native';
import { fileExt } from '../lib/shared';
import { colors, radius, TOUCH } from '../theme/tokens';
import { Text } from './Text';

/** A file's type (PDF, JPG) as a small tile before its name. */
export function FileChip({ name, mimeType }: { name: string; mimeType: string }) {
  return (
    <View style={styles.chip}>
      <Text variant="label" color={colors.attentionInk}>
        {fileExt(name, mimeType)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    width: 36,
    height: TOUCH,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.attention,
  },
});
