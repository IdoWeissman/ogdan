import { useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { PrivateDocumentListDocument } from '../lib/documentQueries';
import { useMessages } from '../lib/language';
import {
  audienceOf,
  audienceText,
  documentName,
  DOCUMENT_TYPES,
  validityText,
} from '../lib/shared';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, text, TOUCH } from '../theme/tokens';
import { ChevronRightIcon, LockIcon, PlusIcon, UsersIcon } from './Icons';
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
  const add = () =>
    router.push({ pathname: '/trips/[id]/bookings/document/add', params: { id: trip.id } });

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
          {documents.map((d, i) => {
            const name = documentName(d);
            const who = audienceText(d);
            const meta = [
              d.issuer,
              validityText(d),
              d.files.length > 0 && t.fileCount(d.files.length),
            ].filter((part): part is string => !!part);
            const Who = d.isMine && audienceOf(d) === 'ME' ? LockIcon : UsersIcon;
            return (
              <Pressable
                key={d.id}
                accessibilityRole="link"
                accessibilityLabel={[name, who, ...meta].join(', ')}
                onPress={() =>
                  router.push({
                    pathname: '/trips/[id]/bookings/document/[documentId]',
                    params: { id: trip.id, documentId: d.id },
                  })
                }
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && styles.rule,
                  pressed && { backgroundColor: colors.bg },
                ]}
              >
                <View style={styles.chip}>
                  <Text variant="label" color={colors.accentStrong} style={styles.chipText}>
                    {DOCUMENT_TYPES[d.type].code}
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
                    <Text variant="ui" color={colors.inkSecondary}>
                      {/* Each part isolated: an English insurer mustn't reorder a Hebrew date. */}
                      {meta.map((part) => `\u2068${part}\u2069`).join(' · ')}
                    </Text>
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
  who: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
