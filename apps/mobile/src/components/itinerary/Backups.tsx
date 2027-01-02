import { useMutation, useQuery } from '@apollo/client/react';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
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
import type { Messages } from '../../../../web/src/lib/i18n/messages';
import { backupNotes, costText, MAX_BACKUPS } from '../../lib/shared';
import { isLargeText } from '../../lib/textScale';
import { useTrip } from '../../lib/trip';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { rowWidth } from '../AgendaRow';
import { Button } from '../Button';
import { SparkleIcon } from '../Icons';
import { Sheet } from '../Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../States';
import { Text } from '../Text';
import { IssueNotes, type PlanIssue } from './IssueNotes';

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
      voteThreshold
      proposals(status: PROPOSED) {
        id
        title
        location
        costPerPerson
        voteCount
      }
    }
  }
`);

/** "Belém · €12.00 pp" */
export function usePlaceAndCost() {
  const it = useMessages().itinerary;
  const { currency } = useTrip().trip;
  return (b: Pick<Backup, 'location' | 'costPerPerson'>) =>
    [b.location, costText(b.costPerPerson, currency, it)].filter(Boolean).join(' · ');
}

/** "Booked · SB-40718", on a backup the group switched away from: the best reason to switch back. */
function useStillBooked() {
  const it = useMessages().itinerary;
  return ({ booking: b }: Backup) =>
    b ? [it.booked, b.confirmationCode].filter(Boolean).join(' · ') : null;
}

function StillBooked({ backup: b }: { backup: Backup }) {
  const words = useStillBooked()(b);
  if (!words) return null;
  return (
    <Text variant="meta" color={colors.inkSecondary} style={{ fontFamily: font.bold }}>
      {words}
    </Text>
  );
}

const aiIdeaText = (b: Backup, t: Messages['itinerary']['backups']) =>
  b.openWhenAdded ? t.aiIdeaOpen : t.aiIdea;

/** Nobody in the group has checked it yet, which the rest of the group can't tell otherwise. */
function AiIdea({ backup: b }: { backup: Backup }) {
  const t = useMessages().itinerary.backups;
  if (!b.suggestedByAi) return null;
  return (
    <View style={styles.aiIdea}>
      <SparkleIcon size={12} color={colors.inkSecondary} />
      <Text variant="meta" color={colors.inkSecondary} style={{ fontFamily: font.bold }}>
        {aiIdeaText(b, t)}
      </Text>
    </View>
  );
}

function InsteadButton({
  backup: b,
  switching,
  onSwitch,
  variant,
}: {
  backup: Backup;
  switching: string | null;
  onSwitch: (backup: Backup) => unknown;
  variant?: 'secondary';
}) {
  const t = useMessages().itinerary.backups;
  const busy = switching === b.id;
  const label = busy ? t.switching : t.instead;
  return (
    <Button
      variant={variant}
      label={label}
      accessibilityLabel={`${label}${t.forTitle(b.title)}`}
      busy={busy}
      disabled={!!switching}
      onPress={() => onSwitch(b)}
      style={styles.instead}
    />
  );
}

/** A second tap this soon was meant for what the first one pressed (the web's secondTap). */
const SECOND_TAP = 400;

/** The next option's edge, so people see there is one: its padding, as letters would be cut off. */
const PEEK = space.m - 4;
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
  booked = false,
  children,
}: {
  /** The plan's. */
  title: string;
  backups: Backup[];
  onOpen: (id: string) => void;
  /** Without it (viewers) backups can only be read. */
  onSwitch?: (backup: Backup) => void;
  /** The one being switched to, while that is saved. */
  switching: string | null;
  /** The plan stands for a booking, which a switch leaves as it is. */
  booked?: boolean;
  children: ReactNode;
}) {
  const t = useMessages().itinerary.backups;
  const meta = usePlaceAndCost();
  const stillBooked = useStillBooked();
  const reduceMotion = useReduceMotion();
  const screen = useWindowDimensions();
  // worked out until it's measured, so the row doesn't jump
  const [measured, setMeasured] = useState<number>();
  const width = measured ?? rowWidth(screen.width);
  const slide = width - PEEK - GAP;
  const step = slide + GAP;
  const track = useRef<ComponentRef<typeof ScrollView>>(null);
  const [at, setAt] = useState(0);
  /** Where a press is taking it: what it passes on the way doesn't count. */
  const heading = useRef<number | null>(null);
  /** When a tap brought Do this instead, which appears under the same finger. */
  const revealed = useRef(0);
  const n = backups.length;
  const shown = Math.min(at, n);
  const backup = backups[shown - 1];
  /** Shows option `i`, and reads it out: what a swipe or a press changed is elsewhere on screen. */
  const show = (i: number) => {
    if (i === at) return;
    setAt(i);
    const b = backups[i - 1];
    AccessibilityInfo.announceForAccessibility(
      b ? `${t.nth(i, n)}${t.forTitle(b.title)}` : t.showsPlan(title),
    );
  };

  // Scroll offsets count from the left in both directions, so right to left starts at the far end.
  const side = (i: number) => (I18nManager.isRTL ? n - i : i);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = side(Math.round(e.nativeEvent.contentOffset.x / step));
    if (heading.current === null) {
      if (i >= 0 && i <= n) show(i);
    } else if (heading.current === i) heading.current = null;
  };
  const next = shown === n ? 0 : shown + 1;
  const only = n === 1 && shown === 0 ? t.named(backups[0]!.title) : null;
  const pager = only ?? (shown === 0 ? t.count(n) : shown === n ? t.backToPlan : t.nextOne);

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
            style={[styles.box, { width: slide }, shown !== i + 1 && styles.edge]}
            {...hiddenUnless(shown === i + 1)}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[
                t.nth(i + 1, n),
                b.title,
                meta(b),
                stillBooked(b),
                b.suggestedByAi && aiIdeaText(b, t),
              ]
                .filter(Boolean)
                .join(', ')}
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
              <StillBooked backup={b} />
              <AiIdea backup={b} />
            </Pressable>
            {onSwitch && booked && (
              <Text variant="meta" color={colors.inkSecondary}>
                {t.bookingStays(title)}
              </Text>
            )}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.line, isLargeText(screen.fontScale) && styles.lineLarge]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={only ?? `${pager}${t.forTitle(title)}`}
          onPress={() => {
            heading.current = next;
            if (shown === 0) revealed.current = Date.now();
            track.current?.scrollTo({ x: side(next) * step, animated: !reduceMotion });
            show(next);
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
            numberOfLines={2}
            style={{ fontFamily: font.bold, flexShrink: 1 }}
          >
            {pager}
          </Text>
        </Pressable>
        {backup && onSwitch && (
          <InsteadButton
            backup={backup}
            switching={switching}
            onSwitch={(b) => Date.now() - revealed.current > SECOND_TAP && onSwitch(b)}
          />
        )}
      </View>
    </View>
  );
}

/** An opened plan's backups: open one, do it instead, or add another. */
export function BackupsSection({
  backups,
  onOpen,
  onSwitch,
  switching,
  bookedTitle,
  notes,
  onAdd,
  onPick,
  onSuggest,
}: {
  backups: Backup[];
  onOpen: (id: string) => void;
  onSwitch?: (backup: Backup) => void;
  switching: string | null;
  /** The plan's title when it stands for a booking, which a switch leaves as it is. */
  bookedTitle?: string;
  /** What its plan says about the weather, true for them as well. */
  notes?: readonly PlanIssue[];
  /** Without it (viewers, a plan that's over) nothing can be added. */
  onAdd?: () => void;
  onPick: () => void;
  /** Without it the AI is off. */
  onSuggest?: () => void;
}) {
  const it = useMessages().itinerary;
  const t = it.backups;
  const isGroup = useTrip().trip.members.length > 1;
  const meta = usePlaceAndCost();
  if (backups.length === 0 && !onAdd) return null;
  return (
    <View style={styles.section}>
      <View style={{ gap: 2 }}>
        <Text variant="strong" accessibilityRole="header">
          {t.title}
        </Text>
        <Text variant="meta" color={colors.inkSecondary}>
          {isGroup && onSwitch ? `${t.hint} ${t.forEveryone}` : t.hint}
        </Text>
      </View>
      {backups.length > 0 && <IssueNotes issues={backupNotes(notes, backups.length)} />}
      {onSwitch && bookedTitle && backups.length > 0 && (
        <Text variant="meta" color={colors.inkSecondary}>
          {t.bookingStays(bookedTitle)}
        </Text>
      )}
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
            <StillBooked backup={b} />
            <AiIdea backup={b} />
          </Pressable>
          {onSwitch && (
            <InsteadButton
              variant="secondary"
              backup={b}
              switching={switching}
              onSwitch={onSwitch}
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
            {onSuggest && (
              <Button
                variant="secondary"
                label={t.suggest}
                icon={<SparkleIcon size={18} color={colors.ink} />}
                onPress={onSuggest}
              />
            )}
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
  const { itinerary, proposals: votes } = useMessages();
  const t = itinerary.backups;
  const meta = usePlaceAndCost();
  const { id } = useTrip().trip;
  const { data, loading, refetch } = useQuery(PlanBackupIdeasDocument, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  const [setBackupFor, { loading: saving }] = useMutation(SetPlanBackupDocument, {
    refetchQueries: 'active',
  });
  const [failed, setFailed] = useState<string | null>(null);
  const threshold = data?.trip?.voteThreshold ?? 0;
  // what the group wants most comes first
  const ideas = data?.trip && [...data.trip.proposals].sort((a, b) => b.voteCount - a.voteCount);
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
              <Text variant="meta" color={colors.inkSecondary}>
                {idea.voteCount
                  ? votes.seats(idea.voteCount, Math.max(threshold, idea.voteCount))
                  : votes.noVotes}
              </Text>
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
    borderColor: colors.inkMuted,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  // beside the plan only its edge shows, where broken dashes look like a drawing fault
  edge: {
    borderStyle: 'solid',
    borderColor: colors.borderInput,
    backgroundColor: colors.accentTint,
  },
  aiIdea: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  words: { minHeight: TOUCH, justifyContent: 'center', gap: 2 },
  instead: { paddingHorizontal: space.m - 4 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.s,
    minHeight: 48,
    marginTop: space.xs,
  },
  // large text leaves no room for both
  lineLarge: { flexWrap: 'wrap' },
  pager: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    flexShrink: 1,
  },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.inkMuted },
  dotOn: { width: 16, backgroundColor: colors.accent },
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
