import { useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PrivateDocumentListDocument } from '../lib/documentQueries';
import { todayIn } from '../lib/format';
import { useMessages } from '../lib/language';
import {
  audienceOf,
  audienceText,
  documentName,
  DOCUMENT_CODES,
  validityText,
  validityWarning,
} from '../lib/shared';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, text, TOUCH } from '../theme/tokens';
import {
  AlertIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LockIcon,
  PlusIcon,
  UsersIcon,
} from './Icons';
import { EmptyBlock, ErrorBlock, Skeleton } from './States';
import { Text } from './Text';

/**
 * Private documents on Bookings (rules §2 · 08): the viewer's own papers for the trip and the ones
 * shared with them. Adding is for every member, viewers too.
 */
export function PrivateDocuments() {
  const { trip } = useTrip();
  const t = useMessages().documents;
  const { data, loading, refetch } = useQuery(PrivateDocumentListDocument, {
    variables: { id: trip.id },
    // Sharing sends no live update (it would say that a private document exists).
    fetchPolicy: 'cache-and-network',
  });
  const documents = data?.trip?.privateDocuments;
  const today = todayIn(trip.timeZone);
  // One row until asked for: the list would push today's bookings off the screen.
  const [unfolded, setUnfolded] = useState(false);
  const folds = (documents?.length ?? 0) > 1;
  const warnings = (documents ?? []).flatMap((d) => validityWarning(d, trip, today) ?? []);
  const add = () => {
    setUnfolded(true); // to show the new one on the way back
    router.push({ pathname: '/trips/[id]/bookings/document/add', params: { id: trip.id } });
  };

  return (
    <View style={{ gap: space.s }}>
      <View style={styles.head}>
        <View style={styles.title}>
          <LockIcon size={16} color={colors.inkSecondary} />
          <Text accessibilityRole="header" color={colors.inkSecondary} style={styles.heading}>
            {t.title}
          </Text>
        </View>
        {!!documents?.length && (
          <Pressable accessibilityRole="button" onPress={add} style={styles.add}>
            <PlusIcon size={16} color={colors.accentStrong} />
            <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
              {t.add}
            </Text>
          </Pressable>
        )}
      </View>
      {!documents && loading ? (
        <Skeleton style={{ height: 64, borderRadius: radius.card }} />
      ) : !documents ? (
        <ErrorBlock message={t.loadFailed} onRetry={() => void refetch()} />
      ) : documents.length === 0 ? (
        <EmptyBlock message={t.empty} action={{ label: t.add, onPress: add }} />
      ) : (
        <View style={styles.panel}>
          {folds && (
            <Pressable
              testID="private-documents-fold"
              accessibilityRole="button"
              accessibilityState={{ expanded: unfolded }}
              onPress={() => setUnfolded((v) => !v)}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.bg }]}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text variant="strong">{t.documentCount(documents.length)}</Text>
                {!unfolded && (
                  <Text variant="ui" color={colors.inkSecondary} numberOfLines={1}>
                    {documents.map((d) => documentName(d)).join(', ')}
                  </Text>
                )}
                {!unfolded && warnings.length > 0 && (
                  <View style={styles.warning}>
                    <AlertIcon size={14} color={colors.attentionInk} />
                    <Text
                      variant="meta"
                      color={colors.attentionInk}
                      style={{ flexShrink: 1, fontFamily: font.semibold }}
                    >
                      {warnings.length === 1 ? warnings[0] : t.shortCount(warnings.length)}
                    </Text>
                  </View>
                )}
              </View>
              <View style={unfolded && { transform: [{ rotate: '180deg' }] }}>
                <ChevronDownIcon size={18} color={colors.inkMuted} />
              </View>
            </Pressable>
          )}
          {(folds && !unfolded ? [] : documents).map((d, i) => {
            const name = documentName(d);
            const who = audienceText(d);
            const warning = validityWarning(d, trip, today);
            const meta = [
              d.issuer,
              !warning && validityText(d),
              d.files.length > 0 && t.fileCount(d.files.length),
            ].filter((part): part is string => !!part);
            const Who = d.isMine && audienceOf(d) === 'ME' ? LockIcon : UsersIcon;
            return (
              <Pressable
                key={d.id}
                accessibilityRole="link"
                accessibilityLabel={[name, who, ...meta, ...(warning ? [warning] : [])].join(', ')}
                onPress={() =>
                  router.push({
                    pathname: '/trips/[id]/bookings/document/[documentId]',
                    params: { id: trip.id, documentId: d.id },
                  })
                }
                style={({ pressed }) => [
                  styles.row,
                  (i > 0 || folds) && styles.rule,
                  pressed && { backgroundColor: colors.bg },
                ]}
              >
                <View style={styles.chip}>
                  <Text variant="label" color={colors.accentStrong} style={styles.chipText}>
                    {DOCUMENT_CODES[d.type]}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <View style={styles.nameLine}>
                    <Text variant="strong">{name}</Text>
                    <View style={styles.who}>
                      <Who size={14} color={colors.inkMuted} />
                      <Text variant="meta" color={colors.inkMuted}>
                        {who}
                      </Text>
                    </View>
                  </View>
                  {meta.length > 0 && (
                    // A text of its own per part: an English insurer mustn't reorder a Hebrew date,
                    // and Android scrambles a direction mark's text when it wraps.
                    <View style={styles.meta}>
                      {meta.map((part, n) => (
                        <View key={n} style={styles.metaPart}>
                          <Text variant="ui" color={colors.inkSecondary} style={{ flexShrink: 1 }}>
                            {part}
                          </Text>
                          {n < meta.length - 1 && (
                            <Text variant="ui" color={colors.inkSecondary}>
                              ·
                            </Text>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                  {warning && (
                    <View style={styles.warning}>
                      <AlertIcon size={14} color={colors.attentionInk} />
                      <Text
                        variant="meta"
                        color={colors.attentionInk}
                        style={{ flexShrink: 1, fontFamily: font.semibold }}
                      >
                        {warning}
                      </Text>
                    </View>
                  )}
                </View>
                <ChevronRightIcon size={18} color={colors.inkMuted} />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Wraps when the phone's text size leaves no room for both.
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.m,
  },
  title: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  heading: { fontFamily: font.extrabold, fontSize: text.body },
  add: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6 },
  panel: {
    overflow: 'hidden',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.m,
    paddingVertical: space.m - 4,
  },
  rule: { borderTopWidth: 1, borderTopColor: colors.border },
  chip: {
    // One width, so the names line up.
    minWidth: TOUCH,
    alignItems: 'center',
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.accentTint,
  },
  chipText: { fontFamily: font.extrabold },
  nameLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.m - 4,
  },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs },
  metaPart: { maxWidth: '100%', flexDirection: 'row', gap: space.xs },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
