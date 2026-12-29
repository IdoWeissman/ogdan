import { StyleSheet, View } from 'react-native';
import type { PrivateDocumentType } from '../gql/graphql';
import { DOCUMENT_CODES } from '../lib/shared';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { Text } from './Text';

/** A private document's type (rules §2 · 08). */
export function DocumentChip({ type }: { type: PrivateDocumentType }) {
  return (
    <View style={styles.chip}>
      <Text variant="label" color={colors.accentStrong} style={{ fontFamily: font.extrabold }}>
        {DOCUMENT_CODES[type]}
      </Text>
    </View>
  );
}

/** Shared with the person, who hasn't opened it yet. */
export function NewPill({ label }: { label: string }) {
  return (
    <View style={styles.pill}>
      <Text variant="label" color={colors.accentStrong} style={{ fontFamily: font.extrabold }}>
        {label}
      </Text>
    </View>
  );
}

/**
 * A text of its own per part: an English insurer mustn't reorder a Hebrew date, and Android scrambles
 * a direction mark's text when it wraps.
 */
export function Parts({ parts, warning = false }: { parts: string[]; warning?: boolean }) {
  const look = warning
    ? { variant: 'meta' as const, color: colors.attentionInk, style: styles.warningPart }
    : { variant: 'ui' as const, color: colors.inkSecondary, style: { flexShrink: 1 } };
  return (
    <View style={[styles.meta, { flexShrink: 1 }]}>
      {parts.map((part, n) => (
        <View key={n} style={styles.metaPart}>
          <Text {...look}>{part}</Text>
          {n < parts.length - 1 && <Text {...look}>·</Text>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    // One width, so the names line up.
    minWidth: TOUCH,
    alignItems: 'center',
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.accentTint,
  },
  pill: {
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.accentTint,
  },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs },
  metaPart: { maxWidth: '100%', flexDirection: 'row', gap: space.xs },
  warningPart: { flexShrink: 1, fontFamily: font.semibold },
});
