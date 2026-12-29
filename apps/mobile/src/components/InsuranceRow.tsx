import { useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { PrivateDocumentListDocument } from '../lib/documentQueries';
import { useMessages } from '../lib/language';
import { documentName, insuranceForOverview } from '../lib/shared';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { CodePlate } from './CodePlate';
import { DocumentChip } from './DocumentParts';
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
  const details = [d.issuer, d.isMine ? null : t.sharedBy(d.owner.name)].filter(
    (line): line is string => !!line,
  );
  return (
    <View style={styles.row} testID="overview-insurance">
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={[name, ...details, ...warnings].join(', ')}
        onPress={() =>
          router.navigate({
            pathname: '/trips/[id]/bookings/document/[documentId]',
            params: { id: trip.id, documentId: d.id, from: 'overview' },
          })
        }
        style={styles.open}
      >
        <DocumentChip type="INSURANCE" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="strong">{name}</Text>
          {details.map((line) => (
            <Text key={line} variant="meta" color={colors.inkMuted}>
              {line}
            </Text>
          ))}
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
      {/* Under the name, across the card: the number to read out, then who to call. */}
      {(d.number || tel) && (
        <View style={styles.actions}>
          {d.number && <CodePlate code={d.number} label={t.types.INSURANCE.number} />}
          {tel && (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t.call(tel.number)}
              onPress={() =>
                void Linking.openURL(tel.href).catch(() => toast(t.callFailed(tel.number), 'error'))
              }
              style={({ pressed }) => [styles.call, pressed && { borderColor: colors.borderInput }]}
            >
              <PhoneIcon size={16} color={colors.ink} />
              <Text variant="strong">{t.callShort}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // Wraps when a long number or large text leaves no room for both.
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m,
    paddingBottom: space.m - 4,
  },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  open: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.m,
    paddingVertical: space.m - 4,
  },
  call: {
    flexGrow: 1,
    justifyContent: 'center',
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
