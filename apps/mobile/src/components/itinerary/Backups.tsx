import { useMutation, useQuery } from '@apollo/client/react';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { graphql } from '../../gql';
import type { MobilePlanFragment } from '../../gql/graphql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { costText, MAX_BACKUPS } from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { rowWidth } from '../AgendaRow';
import { Button } from '../Button';
import { Sheet } from '../Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../States';
import { Text } from '../Text';

type Backup = MobilePlanFragment['backups'][number];

export const SetPlanBackupDocument = graphql(`
  mutation SetPlanBackup($activityId: ID!, $planId: ID) {
    setBackupFor(activityId: $activityId, planId: $planId) {
      id
    }
  }
`);

export const PlanBackupIdeasDocument = graphql(`
  query PlanBackupIdeas($id: ID!) {
    trip(id: $id) {
      id
      proposals(status: PROPOSED) {
        id
        title
        location
        costPerPerson
      }
    }
  }
`);

/** "Belém · €12.00 pp" */
function useMeta() {
  const it = useMessages().itinerary;
  const { currency } = useTrip().trip;
  return (b: Pick<Backup, 'location' | 'costPerPerson'>) =>
    [b.location, costText(b.costPerPerson, currency, it)].filter(Boolean).join(' · ');
}

/** What shows of the next option, so people see there is one. */
const PEEK = space.m;
const GAP = space.s;

/** Screen readers skip what's off screen, as on the web; the line under the row gets them there. */
const hiddenUnless = (shown: boolean) => ({
  accessibilityElementsHidden: !shown,
  importantForAccessibility: shown ? ('auto' as const) : ('no-hide-descendants' as const),
});

/** A plan's row with its backups beside it: swipe, or press the line under it (rules §2 · 03 Backups). */
export function BackupSwipe({
  title,
  backups,
  onOpen,
  onSwitch,
  switching,
  children,
}: {
  /** The plan's. */
  title: string;
  backups: Backup[];
  onOpen: (id: string) => void;
  /** Without it (viewers) backups can only be read. */
  onSwitch?: (backup: Backup) => void;
  switching: boolean;
  children: ReactNode;
}) {
  const t = useMessages().itinerary.backups;
  const meta = useMeta();
  const reduceMotion = useReduceMotion();
  const screen = useWindowDimensions();
  // worked out until it's measured, so the row doesn't jump
  const [measured, setMeasured] = useState<number>();
  const width = measured ?? rowWidth(screen.width, screen.fontScale);
  const slide = width - PEEK - GAP;
  const step = slide + GAP;
  const track = useRef<ComponentRef<typeof ScrollView>>(null);
  const [at, setAt] = useState(0);
  /** Where a press is taking it: what it passes on the way doesn't count. */
  const heading = useRef<number | null>(null);
  const n = backups.length;
  const shown = Math.min(at, n);

  // Scroll offsets count from the left in both directions, so right to left starts at the far end.
  const side = (i: number) => (I18nManager.isRTL ? n - i : i);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = side(Math.round(e.nativeEvent.contentOffset.x / step));
    if (heading.current === null) {
      if (i !== at && i >= 0 && i <= n) setAt(i);
    } else if (heading.current === i) heading.current = null;
  };
  const next = shown === n ? 0 : shown + 1;
  const pager = shown === 0 ? t.count(n) : shown === n ? t.backToPlan : t.nextOne;

  return (
    <View onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={track}
        horizontal
        testID="backups"
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        disableIntervalMomentum
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScroll={onScroll}
        onScrollBeginDrag={() => (heading.current = null)}
        // the last one stops where the others do
        contentContainerStyle={{ gap: GAP, paddingEnd: width - slide }}
      >
        <View style={{ width: slide }} {...hiddenUnless(shown === 0)}>
          {children}
        </View>
        {backups.map((b, i) => (
          <View
            key={b.id}
            style={[styles.box, { width: slide }]}
            {...hiddenUnless(shown === i + 1)}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[t.nth(i + 1, n), b.title, meta(b)].filter(Boolean).join(', ')}
              onPress={() => onOpen(b.id)}
              style={({ pressed }) => [styles.words, pressed && { opacity: 0.7 }]}
            >
              <Text variant="label" color={colors.inkSecondary} style={{ letterSpacing: 0 }}>
                {t.nth(i + 1, n)}
              </Text>
              <Text variant="strong">{b.title}</Text>
              {meta(b) ? (
                <Text variant="meta" color={colors.inkMuted}>
                  {meta(b)}
                </Text>
              ) : null}
            </Pressable>
            {onSwitch && (
              <Button
                label={t.instead}
                accessibilityLabel={`${t.instead}${t.forTitle(b.title)}`}
                disabled={switching}
                onPress={() => onSwitch(b)}
                style={styles.instead}
              />
            )}
          </View>
        ))}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${pager}${t.forTitle(title)}`}
        onPress={() => {
          heading.current = next;
          track.current?.scrollTo({ x: side(next) * step, animated: !reduceMotion });
          setAt(next);
        }}
        style={({ pressed }) => [styles.pager, pressed && { opacity: 0.7 }]}
      >
        <View style={styles.dots}>
          {Array.from({ length: n + 1 }, (_, i) => (
            <View key={i} style={[styles.dot, i === shown && styles.dotOn]} />
          ))}
        </View>
        <Text
          variant="ui"
          color={colors.accentStrong}
          style={{ fontFamily: font.bold, flexShrink: 1 }}
        >
          {pager}
        </Text>
      </Pressable>
    </View>
  );
}

/** An opened plan's backups: open one, do it instead, or add another. */
export function BackupsSection({
  backups,
  onOpen,
  onSwitch,
  switching,
  onAdd,
  onPick,
}: {
  backups: Backup[];
  onOpen: (id: string) => void;
  onSwitch?: (backup: Backup) => void;
  switching: boolean;
  /** Without it (viewers, a plan that's over) nothing can be added. */
  onAdd?: () => void;
  onPick: () => void;
}) {
  const it = useMessages().itinerary;
  const t = it.backups;
  const meta = useMeta();
  if (backups.length === 0 && !onAdd) return null;
  return (
    <View style={styles.section}>
      <View style={{ gap: 2 }}>
        <Text variant="strong" accessibilityRole="header">
          {t.title}
        </Text>
        <Text variant="meta" color={colors.inkSecondary}>
          {t.hint}
        </Text>
      </View>
      {backups.map((b) => (
        <View key={b.id} style={styles.box}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpen(b.id)}
            style={({ pressed }) => [styles.words, pressed && { opacity: 0.7 }]}
          >
            <Text variant="strong">{b.title}</Text>
            {meta(b) ? (
              <Text variant="meta" color={colors.inkMuted}>
                {meta(b)}
              </Text>
            ) : null}
          </Pressable>
          {onSwitch && (
            <Button
              variant="secondary"
              label={t.instead}
              accessibilityLabel={`${t.instead}${t.forTitle(b.title)}`}
              disabled={switching}
              onPress={() => onSwitch(b)}
              style={styles.instead}
            />
          )}
        </View>
      ))}
      {onAdd &&
        (backups.length >= MAX_BACKUPS ? (
          <Text variant="meta" color={colors.inkSecondary}>
            {t.full(MAX_BACKUPS)}
          </Text>
        ) : (
          <>
            <Button variant="secondary" label={t.add} onPress={onAdd} />
            <Pressable accessibilityRole="button" onPress={onPick} style={styles.pick}>
              <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                {it.pickFromIdeas}
              </Text>
            </Pressable>
          </>
        ))}
    </View>
  );
}

/** The group's open ideas, one of which becomes a backup of the plan. */
export function PickBackupSheet({
  planId,
  onClose,
  onAdd,
  onPicked,
}: {
  planId: string;
  /** Writes one instead. */
  onAdd: () => void;
  onClose: () => void;
  onPicked: (idea: { id: string; title: string }) => void;
}) {
  const t = useMessages().itinerary.backups;
  const meta = useMeta();
  const { id } = useTrip().trip;
  const { data, loading, refetch } = useQuery(PlanBackupIdeasDocument, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  const [setBackupFor, { loading: saving }] = useMutation(SetPlanBackupDocument, {
    refetchQueries: 'active',
  });
  const [failed, setFailed] = useState<string | null>(null);
  const ideas = data?.trip?.proposals;
  const pick = async (idea: { id: string; title: string }) => {
    setFailed(null);
    try {
      await setBackupFor({ variables: { activityId: idea.id, planId } });
      onPicked(idea);
    } catch (err) {
      setFailed(messageFromError(err, t.addFailed));
    }
  };
  return (
    <Sheet title={t.pickTitle} onClose={onClose}>
      {!ideas ? (
        loading ? (
          <Skeleton style={{ height: 120, borderRadius: radius.control }} />
        ) : (
          <ErrorBlock message={t.ideasFailed} onRetry={() => refetch()} />
        )
      ) : ideas.length === 0 ? (
        <EmptyBlock
          message={`${t.noIdeas}. ${t.noIdeasBody}`}
          action={{ label: t.add, onPress: onAdd }}
        />
      ) : (
        <>
          <Text variant="meta" color={colors.inkSecondary}>
            {t.pickHint}
          </Text>
          {ideas.map((idea) => (
            <Pressable
              key={idea.id}
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void pick(idea)}
              style={({ pressed }) => [styles.idea, (pressed || saving) && { opacity: 0.7 }]}
            >
              <Text variant="strong">{idea.title}</Text>
              {meta(idea) ? (
                <Text variant="meta" color={colors.inkMuted}>
                  {meta(idea)}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </>
      )}
      {failed ? (
        <Text variant="meta" color={colors.negativeInk} accessibilityRole="alert">
          {failed}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: space.s,
    padding: space.m - 4,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  words: { minHeight: TOUCH, justifyContent: 'center', gap: 2 },
  instead: { marginTop: 'auto', paddingHorizontal: space.s },
  pager: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    marginBottom: -space.s,
  },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.inkMuted, opacity: 0.6 },
  dotOn: { width: 16, backgroundColor: colors.accent, opacity: 1 },
  section: {
    gap: space.s,
    paddingTop: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pick: { minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
  idea: {
    minHeight: 56,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.s,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
});
