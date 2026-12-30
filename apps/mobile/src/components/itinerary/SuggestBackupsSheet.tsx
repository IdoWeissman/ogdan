import { useMutation } from '@apollo/client/react';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Linking, Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import { codeFromError, messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import {
  fromSuggestion,
  ideasKey,
  keptIdeas,
  lookUpUrl,
  MAX_BACKUPS,
  whenText,
  type Idea,
} from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { CheckIcon, ExternalIcon, SparkleIcon } from '../Icons';
import { Sheet } from '../Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../States';
import { Text } from '../Text';

export const SuggestPlanBackupsDocument = graphql(`
  mutation SuggestPlanBackups($planId: ID!, $besides: [String!]) {
    suggestBackups(planId: $planId, besides: $besides) {
      title
      why
      location
      durationMinutes
    }
  }
`);

export const AddPlanBackupsDocument = graphql(`
  mutation AddPlanBackups($planId: ID!, $backups: [BackupInput!]!) {
    addSuggestedBackups(planId: $planId, backups: $backups) {
      id
      title
    }
  }
`);

/** What the AI would do instead of the plan; the ones ticked become its backups (rules §2 · 03 Backups). */
export function SuggestBackupsSheet({
  plan,
  day,
  onClose,
  onAdded,
}: {
  plan: { id: string; title: string; backups: unknown[] } & Omit<
    Parameters<typeof ideasKey>[0],
    'id'
  > &
    Parameters<typeof whenText>[0];
  /** The id of its day. */
  day?: string;
  onClose: () => void;
  onAdded: (backups: { id: string; title: string }[]) => void;
}) {
  const it = useMessages().itinerary;
  const t = it.backups;
  const [suggest] = useMutation(SuggestPlanBackupsDocument);
  const [addBackups, { loading: saving }] = useMutation(AddPlanBackupsDocument, {
    refetchQueries: 'active',
  });
  const key = ideasKey(plan, day);
  const kept = keptIdeas.get(key);
  const [asking, setAsking] = useState(!kept);
  const [failed, setFailed] = useState<{
    message: string;
    asking: boolean;
    limit?: boolean;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<Idea[]>(kept?.ideas ?? []);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(kept?.chosen ?? new Set());
  const { trip } = useTrip();
  const room = MAX_BACKUPS - plan.backups.length;
  const full = chosen.size >= room;

  const ask = async () => {
    setAsking(true);
    // a question that failed is still said while it's tried again
    setFailed((was) => (was?.asking ? was : null));
    try {
      const besides = suggestions.map((s) => s.title);
      const { data } = await suggest({ variables: { planId: plan.id, besides } });
      const ideas = [...suggestions, ...(data?.suggestBackups ?? [])];
      setSuggestions(ideas);
      // also when the list was closed meanwhile
      keptIdeas.set(key, { ideas, chosen: keptIdeas.get(key)?.chosen ?? chosen });
      setFailed(null);
      AccessibilityInfo.announceForAccessibility(t.suggestHint(room));
    } catch (err) {
      const limit = codeFromError(err) === 'RATE_LIMITED';
      setFailed({ asking: true, limit, message: messageFromError(err, t.suggestFailed) });
    } finally {
      setAsking(false);
    }
  };
  // each question costs money, so opening asks once, also when React mounts twice
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || kept) return;
    asked.current = true;
    void ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (suggestions.length) keptIdeas.set(key, { ideas: suggestions, chosen });
  }, [key, suggestions, chosen]);

  const toggle = (title: string) => {
    const next = new Set(chosen);
    if (!next.delete(title)) next.add(title);
    setChosen(next);
  };
  const add = async () => {
    setFailed(null);
    try {
      const backups = suggestions.filter((s) => chosen.has(s.title)).map(fromSuggestion);
      const { data } = await addBackups({ variables: { planId: plan.id, backups } });
      keptIdeas.delete(key);
      onAdded(data?.addSuggestedBackups ?? []);
    } catch (err) {
      setFailed({ asking: false, message: messageFromError(err, t.addFailed) });
    }
  };

  return (
    <Sheet
      title={t.suggestTitle}
      // what's being added would be saved anyway, and come back to a closed sheet
      onClose={() => !saving && onClose()}
      footer={
        suggestions.length > 0 && (
          <View style={{ gap: space.s }}>
            {failed ? (
              <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
                {failed.message}
              </Text>
            ) : null}
            {full && !failed ? (
              <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
                {t.noMoreRoom(MAX_BACKUPS)}
              </Text>
            ) : null}
            <Button
              label={saving ? it.form.adding : t.addChosen(chosen.size)}
              busy={saving}
              disabled={chosen.size === 0 || chosen.size > room}
              onPress={() => void add()}
            />
          </View>
        )
      }
    >
      <Text variant="strong">{t.insteadOf(plan.title, whenText(plan))}</Text>
      {asking || suggestions.length > 0 ? (
        <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
          {suggestions.length > 0 ? t.suggestHint(room) : t.suggesting(plan.title)}
        </Text>
      ) : null}
      {suggestions.map((s) => {
        const on = chosen.has(s.title);
        const off = saving || (full && !on);
        const length = it.plan.duration(
          Math.floor((s.durationMinutes ?? 0) / 60),
          (s.durationMinutes ?? 0) % 60,
        );
        const meta = [s.location, s.durationMinutes && t.about(length)].filter(Boolean).join(' · ');
        const words = off ? colors.inkMuted : colors.inkSecondary;
        return (
          <View key={s.title} style={[styles.option, on && styles.on, off && styles.off]}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: off }}
              disabled={off}
              onPress={() => toggle(s.title)}
              style={({ pressed }) => [styles.choice, pressed && { opacity: 0.7 }]}
            >
              <View style={[styles.box, on && styles.boxOn]}>
                {on && <CheckIcon size={14} color={colors.surface} strokeWidth={3} />}
              </View>
              <View style={styles.words}>
                <Text variant="strong" color={off ? colors.inkMuted : undefined}>
                  {s.title}
                </Text>
                {meta ? (
                  <Text variant="meta" color={words}>
                    {meta}
                  </Text>
                ) : null}
                <Text variant="meta" color={words}>
                  {s.why}
                </Text>
              </View>
            </Pressable>
            {/* its own row, so looking it up never ticks it */}
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${t.lookUp}${t.forTitle(s.title)}`}
              onPress={() => void Linking.openURL(lookUpUrl(s, trip.destination))}
              style={({ pressed }) => [styles.lookUp, pressed && { opacity: 0.7 }]}
            >
              <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                {t.lookUp}
              </Text>
              <ExternalIcon size={14} color={colors.accentStrong} />
            </Pressable>
          </View>
        );
      })}
      {asking && !failed ? (
        <>
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
        </>
      ) : null}
      {failed && suggestions.length === 0 ? (
        // the day's limit doesn't go away by trying again
        failed.limit ? (
          <EmptyBlock message={failed.message} />
        ) : (
          <ErrorBlock message={failed.message} onRetry={ask} />
        )
      ) : null}
      {suggestions.length > 0 && !asking && !full && !failed?.limit && (
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void ask()}
          style={styles.more}
        >
          <SparkleIcon size={16} color={colors.accentStrong} />
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {t.suggestMore}
          </Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  option: { borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.control },
  off: { backgroundColor: colors.surfaceMuted },
  choice: {
    minHeight: 56,
    flexDirection: 'row',
    gap: space.m - 4,
    padding: space.m - 4,
    paddingBottom: 0,
  },
  lookUp: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    // under the words, not the box
    marginStart: 22 + 2 * (space.m - 4),
    paddingEnd: space.m,
  },
  on: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  words: { flex: 1, gap: 2 },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  skeleton: { height: 112, borderRadius: radius.control },
  more: {
    minHeight: TOUCH,
    flexDirection: 'row',
    gap: space.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
