import { useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useShareIntentContext } from 'expo-share-intent';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRightIcon } from '../../src/components/Icons';
import { Segmented } from '../../src/components/Segmented';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../src/components/States';
import { Text } from '../../src/components/Text';
import { graphql } from '../../src/gql';
import { daysUntil, formatDateRange, todayIn } from '../../src/lib/format';
import { useMessages } from '../../src/lib/language';
import { fromShareIntent, putSharedImport } from '../../src/lib/sharedImport';
import { fileExt, looksLikePlaces } from '../../src/lib/shared';
import { colors, font, radius, space, TOUCH } from '../../src/theme/tokens';

export const ShareTripsDocument = graphql(`
  query ShareTrips {
    trips {
      id
      name
      destination
      startDate
      endDate
      timeZone
      myRole
    }
  }
`);

/**
 * "Share to Ogdan" (rules M1–M4 · App share): something shared from another app (a confirmation
 * PDF, a screenshot, an email's text, a Google Maps place) lands here. Say whether it's a booking
 * or places when it could be either (then the trips show), choose the trip, and Add booking or Import places opens with it.
 */
export default function ShareScreen() {
  const { account, trips: tripText, importPlaces: places } = useMessages();
  const msg = account.share;
  const insets = useSafeAreaInsets();
  const { shareIntent, resetShareIntent } = useShareIntentContext();
  const shared = useMemo(() => fromShareIntent(shareIntent), [shareIntent]);
  // Import places reads text and one picture; a PDF, an email or several files are bookings.
  const [first] = shared.files;
  const either = first
    ? shared.files.length === 1 && /^image\//.test(first.mimeType)
    : !!shared.text;
  const [picked, setPicked] = useState<'booking' | 'places' | null>(null);
  // null: it could be either, so the trips wait for an answer.
  const kind = !either
    ? 'booking'
    : (picked ?? (looksLikePlaces(shared.text ?? '') ? 'places' : null));
  const { data, loading, error, refetch } = useQuery(ShareTripsDocument, {
    fetchPolicy: 'cache-and-network',
  });

  // Trips you can add bookings to, the one happening now first, then the soonest; past trips last.
  const trips = useMemo(() => {
    const list = (data?.trips ?? []).filter((t) => t.myRole !== 'VIEWER');
    const rank = (t: (typeof list)[number]) => {
      const today = todayIn(t.timeZone);
      const on = today >= t.startDate.slice(0, 10) && today <= t.endDate.slice(0, 10);
      return on ? 0 : daysUntil(t.endDate) >= 0 ? 1 : 2;
    };
    return [...list].sort((a, b) => rank(a) - rank(b) || a.startDate.localeCompare(b.startDate));
  }, [data]);

  const close = () => {
    resetShareIntent();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const choose = (tripId: string) => {
    const key = putSharedImport(shared);
    resetShareIntent();
    router.replace({
      pathname: kind === 'places' ? '/trips/[id]/itinerary/import' : '/trips/[id]/bookings/add',
      params: { id: tripId, shared: key },
    });
  };

  const nothing = shared.files.length === 0 && !shared.text;

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.head, { paddingTop: insets.top + space.xs }]}>
        <Pressable accessibilityRole="button" onPress={close} style={styles.headBtn}>
          <Text variant="ui" color={colors.surface} style={styles.bold}>
            {msg.cancel}
          </Text>
        </Pressable>
        <Text
          variant="title"
          color={colors.surface}
          accessibilityRole="header"
          style={{ flex: 1, textAlign: 'center' }}
        >
          {msg.title}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {nothing ? (
          <EmptyBlock message={msg.nothing} />
        ) : (
          <View style={styles.card}>
            <Text variant="label" color={colors.inkMuted}>
              {msg.shared}
            </Text>
            {shared.files.map((f) => (
              <View key={f.uri} style={styles.file}>
                <View style={styles.fileChip}>
                  <Text variant="label" color={colors.inkSecondary}>
                    {fileExt(f.name, f.mimeType)}
                  </Text>
                </View>
                <Text variant="ui" numberOfLines={1} style={[styles.semibold, { flex: 1 }]}>
                  {f.name}
                </Text>
              </View>
            ))}
            {shared.text && (
              <Text variant="ui" color={colors.inkSecondary} numberOfLines={4}>
                {shared.text}
              </Text>
            )}
          </View>
        )}

        {!nothing && (
          <>
            {either && (
              <View style={{ gap: space.s }}>
                <Text variant="strong">{places.app.kind}</Text>
                <Segmented
                  kind="radio"
                  label={places.app.kind}
                  value={kind}
                  onChange={setPicked}
                  options={[
                    { value: 'booking', label: places.app.booking },
                    { value: 'places', label: places.app.places },
                  ]}
                />
              </View>
            )}
            {kind && (
              <Text variant="strong" accessibilityRole="header">
                {msg.which}
              </Text>
            )}
            {!kind ? null : loading && !data ? (
              <>
                <Skeleton style={{ height: 64, borderRadius: radius.card }} />
                <Skeleton style={{ height: 64, borderRadius: radius.card }} />
              </>
            ) : error && !data ? (
              <ErrorBlock message={tripText.loadFailed} onRetry={() => refetch()} />
            ) : trips.length === 0 ? (
              <EmptyBlock message={msg.noTrips} />
            ) : (
              <View style={styles.list}>
                {trips.map((t, i) => (
                  <Pressable
                    key={t.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${t.name}, ${formatDateRange(t.startDate, t.endDate)}`}
                    onPress={() => choose(t.id)}
                    style={({ pressed }) => [
                      styles.trip,
                      i > 0 && styles.rule,
                      pressed && { backgroundColor: colors.bg },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="strong" numberOfLines={1}>
                        {t.name}
                      </Text>
                      <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                        {[t.destination, formatDateRange(t.startDate, t.endDate)]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <ChevronRightIcon size={18} color={colors.inkMuted} />
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    paddingBottom: space.xs,
    backgroundColor: colors.sign,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  content: { padding: space.m, paddingTop: space.l, paddingBottom: space.xl, gap: space.m },
  card: {
    gap: space.s,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  file: { flexDirection: 'row', alignItems: 'center', gap: space.m - 4 },
  fileChip: {
    width: 40,
    height: 42,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  list: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  trip: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
  rule: { borderTopWidth: 1, borderTopColor: colors.border },
});
