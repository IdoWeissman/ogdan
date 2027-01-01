import { useMutation } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Linking, Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import { codeFromError, messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import {
  ACTIVITY_KINDS,
  fromSuggestion,
  ideasKey,
  keepAnswer,
  keptIdeas,
  lookUpUrl,
  MAX_BACKUPS,
  NO_WISHES,
  sameWishes,
  toggleKind,
  whenText,
  WISH_NOTE_LENGTH,
  wishesInput,
  type Idea,
  type Wishes,
} from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { CheckIcon, ExternalIcon, PinIcon, SparkleIcon } from '../Icons';
import { Sheet } from '../Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../States';
import { Text } from '../Text';
import { TextField } from '../TextField';

export const SuggestPlanBackupsDocument = graphql(`
  mutation SuggestPlanBackups($planId: ID!, $besides: [String!], $wishes: BackupWishes) {
    suggestBackups(planId: $planId, besides: $besides, wishes: $wishes) {
      title
      why
      location
      durationMinutes
      place {
        googlePlaceId
        openThen
      }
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

/**
 * Asks what they feel like, then lists what the AI would do instead of the plan; the ones ticked become
 * its backups (rules §2 · 03 Backups).
 */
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
  const [wishes, setWishes] = useState<Wishes>(kept?.wishes ?? NO_WISHES);
  /** What the ideas were asked for: the form can be changed and left again. */
  const [askedFor, setAskedFor] = useState(wishes);
  const [choosing, setChoosing] = useState(!kept?.ideas.length && !kept?.asking);
  const [asking, setAsking] = useState(!!kept?.asking);
  /** What's asked for is something else, so the ideas nobody ticked are on their way out. */
  const [replacing, setReplacing] = useState(false);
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

  const ask = (wanted: Wishes, instead = false) => {
    const before = askedFor;
    setAsking(true);
    setReplacing(instead);
    setAskedFor(wanted);
    // a question that failed is still said while it's tried again
    setFailed((was) => (was?.asking ? was : null));
    const besides = suggestions
      .map((s) => s.title)
      .filter((title) => !instead || chosen.has(title));
    const answer = async () => {
      try {
        const { data } = await suggest({
          variables: { planId: plan.id, besides, wishes: wishesInput(wanted) },
        });
        const ideas = keepAnswer(key, data?.suggestBackups ?? [], wanted, instead);
        if (ideas) setSuggestions(ideas);
        setFailed(null);
        AccessibilityInfo.announceForAccessibility(t.suggestHint(room));
      } catch (err) {
        // the ideas still listed are what was asked for before
        if (suggestions.length) setAskedFor(before);
        const kept = keptIdeas.get(key);
        if (kept) keptIdeas.set(key, { ...kept, asking: undefined });
        const limit = codeFromError(err) === 'RATE_LIMITED';
        setFailed({ asking: true, limit, message: messageFromError(err, t.suggestFailed) });
      } finally {
        setAsking(false);
        setReplacing(false);
      }
    };
    const asking = answer();
    keptIdeas.set(key, { ideas: suggestions, chosen, wishes: before, asking });
    return asking;
  };
  /** From the form: the ideas nobody ticked make room when something else is asked for. */
  const submit = () => {
    setFailed(null);
    setChoosing(false);
    void ask(wishes, !sameWishes(wishes, askedFor));
  };

  useEffect(() => {
    // what's typed in the form is only kept until there are ideas, which say what they're for
    const draft = choosing && !suggestions.length;
    keptIdeas.set(key, {
      ...keptIdeas.get(key),
      ideas: suggestions,
      chosen,
      wishes: draft ? wishes : askedFor,
    });
  }, [key, suggestions, chosen, wishes, askedFor, choosing]);

  // closed while it was asked, and opened again: waits for that answer, as another one costs money
  useEffect(() => {
    let here = true;
    void kept?.asking?.then(() => {
      if (!here) return;
      const now = keptIdeas.get(key);
      setSuggestions(now?.ideas ?? []);
      setAskedFor(now?.wishes ?? NO_WISHES);
      setChoosing(!now?.ideas.length);
      setAsking(false);
    });
    return () => {
      here = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const ideas = replacing ? suggestions.filter((s) => chosen.has(s.title)) : suggestions;
  const listed = !choosing && ideas.length > 0;
  const wanted = [...askedFor.kinds.map((kind) => t.kinds[kind]), askedFor.note.trim()].filter(
    Boolean,
  );

  return (
    <Sheet
      title={t.suggestTitle}
      // what's being added would be saved anyway, and come back to a closed sheet
      onClose={() => !saving && onClose()}
      footer={
        choosing ? (
          <View style={{ gap: space.s }}>
            <Button
              testID="suggest-ideas"
              label={t.suggestSubmit}
              icon={<SparkleIcon size={18} color={colors.surface} />}
              onPress={submit}
            />
            {suggestions.length > 0 && (
              <Button
                variant="secondary"
                label={t.backToIdeas}
                onPress={() => {
                  setWishes(askedFor);
                  setChoosing(false);
                }}
              />
            )}
          </View>
        ) : (
          listed && (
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
        )
      }
    >
      <Text variant="strong">{t.insteadOf(plan.title, whenText(plan))}</Text>
      {choosing ? (
        <>
          <View style={{ gap: space.s }}>
            <Text variant="strong">{t.feelLike}</Text>
            <View style={styles.kinds}>
              {ACTIVITY_KINDS.map((kind) => {
                const on = wishes.kinds.includes(kind);
                return (
                  <Pressable
                    key={kind}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setWishes(toggleKind(wishes, kind))}
                    style={[styles.kind, on && styles.kindOn]}
                  >
                    <Text
                      variant="ui"
                      color={on ? colors.surface : colors.ink}
                      style={{ fontFamily: font.semibold }}
                    >
                      {t.kinds[kind]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text variant="meta" color={colors.inkMuted}>
              {t.feelLikeHint}
            </Text>
          </View>
          <TextField
            label={t.note}
            placeholder={t.notePlaceholder}
            maxLength={WISH_NOTE_LENGTH}
            value={wishes.note}
            onChangeText={(note) => setWishes({ ...wishes, note })}
            returnKeyType="done"
            onSubmitEditing={submit}
          />
        </>
      ) : (
        <View style={styles.wanted}>
          <Text variant="meta" color={colors.inkSecondary} style={{ flex: 1 }}>
            {t.lookingFor(wanted.join(', ') || null)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.changeWishes}${t.changeWishesOf}`}
            accessibilityState={{ disabled: saving || asking }}
            disabled={saving || asking}
            onPress={() => setChoosing(true)}
            style={({ pressed }) => [styles.change, pressed && { opacity: 0.7 }]}
          >
            <Text
              variant="ui"
              color={saving || asking ? colors.inkMuted : colors.accentStrong}
              style={{ fontFamily: font.bold }}
            >
              {t.changeWishes}
            </Text>
          </Pressable>
        </View>
      )}
      {!choosing && (asking || listed) ? (
        <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
          {listed ? t.suggestHint(room) : t.suggesting(plan.title)}
        </Text>
      ) : null}
      {(listed ? ideas : []).map((s) => {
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
                <View style={styles.found}>
                  {s.place ? (
                    <View style={styles.foundIcon}>
                      {s.place.openThen ? (
                        <CheckIcon size={14} color={words} />
                      ) : (
                        <PinIcon size={14} color={words} />
                      )}
                    </View>
                  ) : null}
                  <Text
                    variant="meta"
                    color={words}
                    style={[{ flexShrink: 1 }, s.place && { fontFamily: font.semibold }]}
                  >
                    {s.place ? t.onMap(s.place.openThen ?? null) : t.notOnMap}
                  </Text>
                </View>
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
      {failed && !choosing && suggestions.length === 0 ? (
        // the day's limit doesn't go away by trying again
        failed.limit ? (
          <EmptyBlock message={failed.message} />
        ) : (
          <ErrorBlock message={failed.message} onRetry={() => ask(askedFor)} />
        )
      ) : null}
      {listed && !asking && !full && !failed?.limit && (
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void ask(askedFor)}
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
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  kind: {
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.m,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  kindOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  wanted: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  change: { minHeight: TOUCH, minWidth: TOUCH, alignItems: 'flex-end', justifyContent: 'center' },
  found: { flexDirection: 'row', gap: space.xs },
  foundIcon: { paddingTop: 2 },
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
