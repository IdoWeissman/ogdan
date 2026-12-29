import { useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PrivateDocumentListDocument } from '../lib/documentQueries';
import { useMessages } from '../lib/language';
import { DOCUMENT_CODES, documentName, insuranceForOverview } from '../lib/shared';
import { isLargeText } from '../lib/textScale';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { AlertIcon, PhoneIcon } from './Icons';
import { ErrorBlock } from './States';
import { Text } from './Text';
import { useToast } from './Toast';

/**
 * During the trip: whose insurance to call, one tap from the Overview (rules §2 · 10), or that the
 * viewer's own doesn't cover it, which it says before the trip too.
 */
export function InsuranceRow({ today }: { today: string }) {
  const { trip } = useTrip();
  const t = useMessages().documents;
  const toast = useToast();
  const stacked = isLargeText(useWindowDimensions().fontScale);
  const { data, error, refetch } = useQuery(PrivateDocumentListDocument, {
    variables: { id: trip.id },
    fetchPolicy: 'cache-and-network',
  });
  if (error && !data && today < trip.startDate.slice(0, 10)) return null;
  // Nothing at all would look like having no insurance.
  if (error && !data) return <ErrorBlock message={t.insuranceFailed} onRetry={() => refetch()} />;
  const shown = insuranceForOverview(data?.trip?.privateDocuments ?? [], trip, today);
  if (!shown) return null;
  const { document: d, warnings, tel } = shown;
  const name = documentName(d);
  const number = t.types.INSURANCE.number;
  const details = [d.issuer, d.isMine ? null : t.sharedBy(d.owner.name)].filter(
    (line): line is string => !!line,
  );
  return (
    <View style={[styles.row, stacked && styles.stacked]} testID="overview-insurance">
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={[name, ...details, d.number && `${number} ${d.number}`, ...warnings]
          .filter(Boolean)
          .join(', ')}
        onPress={() =>
          router.navigate({
            pathname: '/trips/[id]/bookings/document/[documentId]',
            params: { id: trip.id, documentId: d.id, from: 'overview' },
          })
        }
        style={[styles.open, !stacked && { flex: 1 }]}
      >
        <View style={styles.chip}>
          <Text variant="label" color={colors.accentStrong} style={{ fontFamily: font.extrabold }}>
            {DOCUMENT_CODES.INSURANCE}
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="strong">{name}</Text>
          {details.map((line) => (
            <Text key={line} variant="meta" color={colors.inkMuted}>
              {line}
            </Text>
          ))}
          {d.number && (
            <Text variant="meta" color={colors.inkMuted}>
              {number} {/* Left to right in Hebrew too. */}
              <Text variant="meta" style={{ fontFamily: 'monospace', fontWeight: '700' }}>
                {`\u2066${d.number}\u2069`}
              </Text>
            </Text>
          )}
          {warnings.map((line) => (
            <View key={line} style={styles.warning}>
              <AlertIcon size={14} color={colors.attentionInk} />
              <Text
                variant="meta"
                color={colors.attentionInk}
                style={{ flex: 1, fontFamily: font.semibold }}
              >
                {line}
              </Text>
            </View>
          ))}
        </View>
      </Pressable>
      {tel && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t.call(tel.number)}
          onPress={() =>
            void Linking.openURL(tel.href).catch(() => toast(t.callFailed(tel.number), 'error'))
          }
          style={({ pressed }) => [
            styles.call,
            stacked && styles.callStacked,
            pressed && { borderColor: colors.borderInput },
          ]}
        >
          <PhoneIcon size={16} color={colors.ink} />
          <Text variant="strong">{t.callShort}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingRight: space.m - 4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // With large text there is no room beside the name: Call goes under it, full width.
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 0, paddingRight: 0 },
  callStacked: {
    justifyContent: 'center',
    marginHorizontal: space.m - 4,
    marginBottom: space.m - 4,
  },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  open: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingLeft: space.m,
    paddingVertical: space.m - 4,
  },
  chip: {
    minWidth: TOUCH,
    alignItems: 'center',
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.accentTint,
  },
  call: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.m - 4,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
