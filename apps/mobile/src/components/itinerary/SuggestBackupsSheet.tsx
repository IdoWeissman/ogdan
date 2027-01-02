import { useMutation } from '@apollo/client/react';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { graphql } from '../../gql';
import { assistant } from '../../lib/assistant';
import { codeFromError, messageFromError, reasonFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import {
  ACTIVITY_KINDS,
  awayText,
  checkText,
  failureKind,
  FEW_QUESTIONS,
  fromSuggestion,
  hourOf,
  ideasKey,
  dropIdeas,
  keepAnswer,
  keepIdeas,
  keptIdeas,
  lookUpUrl,
  MAX_BACKUPS,
  NO_WISHES,
  openIdeas,
  sameWishes,
  toggleKind,
  whenText,
  WISH_NOTE_LENGTH,
  wishesInput,
  wishesText,
  type AskFailure,
  type Idea,
  type weatherFor,
  type Wishes,
} from '../../lib/shared';
import { isLargeText } from '../../lib/textScale';
import { useTrip } from '../../lib/trip';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { CheckIcon, ExternalIcon, PinIcon, SparkleIcon } from '../Icons';
import { Sheet } from '../Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../States';
import { Text } from '../Text';
import { TextField } from '../TextField';
import { IssueNotes } from './IssueNotes';

export const SuggestPlanBackupsDocument = graphql(`
  mutation SuggestPlanBackups(
    $planId: ID!
    $besides: [String!]
    $wishes: BackupWishes
    $weather: WeatherCondition
  ) {
    suggestBackups(planId: $planId, besides: $besides, wishes: $wishes, weather: $weather) {
      title
      why
      location
      durationMinutes
      onePlace
      place {
        googlePlaceId
        openThen
        metresAway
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
  weather,
  onClose,
  onAdded,
  onWrite,
  onAnswered,
}: {
  plan: { id: string; title: string; backups: unknown[] } & Omit<
    Parameters<typeof ideasKey>[0],
    'id'
  > &
    Parameters<typeof whenText>[0] &
    Parameters<typeof hourOf>[0];
  /** The id of its day. */
  day?: string;
  /** What the forecast says about it; the AI is told too. */
  weather?: ReturnType<typeof weatherFor>;
  onClose: () => void;
  /** `putBack` keeps the ideas again, for Undo. */
  onAdded: (backups: { id: string; title: string }[], putBack: () => void) => void;
  /** Adds one themselves instead. */
  onWrite: () => void;
  /** It was closed while it asked, and there's an answer: how many ideas, none when it failed, and what they're kept by. */
  onAnswered: (ideas: number, key: string) => void;
}) {
  const { common, itinerary: it } = useMessages();
  const t = it.backups;
  const [suggest] = useMutation(SuggestPlanBackupsDocument);
  const [addBackups, { loading: saving }] = useMutation(AddPlanBackupsDocument, {
    refetchQueries: 'active',
  });
  const key = ideasKey(plan, day);
  const kept = keptIdeas.get(key);
  const [wishes, setWishes] = useState<Wishes>(kept?.failure?.wanted ?? kept?.wishes ?? NO_WISHES);
  /** What the ideas were asked for: the form can be changed and left again. */
  const [askedFor, setAskedFor] = useState<Wishes>(kept?.wishes ?? NO_WISHES);
  const [choosing, setChoosing] = useState(!kept?.ideas.length && !kept?.asking && !kept?.failure);
  const [asking, setAsking] = useState(!!kept?.asking);
  /** What's asked for is something else, so the ideas nobody ticked are on their way out. */
  const [replacing, setReplacing] = useState(!!kept?.asking && !!kept.replacing);
  const [failed, setFailed] = useState<AskFailure | { kind: 'add'; message: string } | null>(
    kept?.failure ?? null,
  );
  const [suggestions, setSuggestions] = useState<Idea[]>(kept?.ideas ?? []);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(kept?.chosen ?? new Set());
  const { trip } = useTrip();
  const here = useRef(true);
  /** They're backups now: nothing is kept, also when a question still out is answered. */
  const added = useRef(false);
  const room = MAX_BACKUPS - plan.backups.length;
  const full = chosen.size >= room;

  const ask = (wish: Wishes, instead = false) => {
    if (asking) return Promise.resolve();
    const besides = suggestions
      .map((s) => s.title)
      .filter((title) => !instead || chosen.has(title));
    const before = askedFor;
    const wanted = { ...wish, indoors: !!weather && (!besides.length || !!before.indoors) };
    setAsking(true);
    setReplacing(instead);
    setAskedFor(wanted);
    // a question that failed is still said while it's tried again
    setFailed((was) => (was && was.kind !== 'add' && was.instead === instead ? was : null));
    const answer = async () => {
      try {
        const { data } = await suggest({
          variables: {
            planId: plan.id,
            besides,
            wishes: wishesInput(wanted),
            weather: weather?.condition,
          },
        });
        const more = data?.suggestBackups ?? [];
        const ideas = keepAnswer(key, more, wanted, instead);
        if (ideas) setSuggestions(ideas);
        setFailed(null);
        if (ideas && !openIdeas.has(key)) onAnswered(more.length, key);
        if (ideas && here.current)
          AccessibilityInfo.announceForAccessibility(
            t.arrived(more.length, ideas.length > more.length),
          );
      } catch (err) {
        // the ideas still listed are what was asked for before
        const listedFor = suggestions.length ? before : wanted;
        setAskedFor(listedFor);
        const failure: AskFailure = {
          kind: failureKind(codeFromError(err), reasonFromError(err)),
          message: messageFromError(err, t.suggestFailed),
          wanted,
          instead,
        };
        setFailed(failure);
        const kept = keptIdeas.get(key);
        if (kept)
          keepIdeas(key, {
            ...kept,
            wishes: listedFor,
            asking: undefined,
            replacing: undefined,
            // closed meanwhile: said when it's opened again
            failure: here.current ? undefined : failure,
          });
        if (kept && !openIdeas.has(key)) onAnswered(0, key);
      } finally {
        setAsking(false);
        setReplacing(false);
      }
    };
    const answered = answer();
    keepIdeas(key, {
      ideas: suggestions,
      chosen,
      wishes: before,
      asking: answered,
      replacing: instead,
    });
    return answered;
  };
  /**
   * From the form: the ideas nobody ticked make room when something else is asked for. With nothing
   * changed it's back to them, as asking again would only cost a question.
   */
  const submit = () => {
    if (noneLeft) return;
    setFailed(null);
    setChoosing(false);
    if (!suggestions.length || !sameWishes({ ...wishes, indoors: !!weather }, askedFor))
      void ask(wishes, suggestions.length > 0);
  };

  useEffect(() => {
    if (added.current) return;
    // what's typed in the form is only kept until there are ideas, which say what they're for
    const draft = choosing && !suggestions.length;
    keepIdeas(key, {
      ...keptIdeas.get(key),
      ideas: suggestions,
      chosen,
      // the ideas listed are still for what was asked before
      wishes: draft ? wishes : asking ? (keptIdeas.get(key)?.wishes ?? askedFor) : askedFor,
      failure: undefined, // it's shown now
    });
  }, [key, suggestions, chosen, wishes, askedFor, choosing, asking]);

  // closed while it was asked, and opened again: waits for that answer, as another one costs money
  useEffect(() => {
    let waits = true;
    here.current = true;
    openIdeas.add(key);
    void kept?.asking?.then(() => {
      if (!waits) return;
      const now = keptIdeas.get(key);
      const ideas = now?.ideas ?? [];
      setSuggestions(ideas);
      setAskedFor(now?.wishes ?? NO_WISHES);
      if (now?.failure) {
        setFailed(now.failure);
        setWishes(now.failure.wanted);
        keepIdeas(key, { ...now, failure: undefined });
      } else AccessibilityInfo.announceForAccessibility(t.arrived(ideas.length, false));
      setChoosing(!ideas.length && !now?.failure);
      setAsking(false);
      setReplacing(false);
    });
    return () => {
      waits = false;
      here.current = false;
      openIdeas.delete(key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** How many questions are left today; null while that isn't known. */
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (asking) return;
    let waits = true;
    assistant.fetchStatus(trip.id).then(
      ({ remaining }) => waits && setLeft(remaining),
      // the API says so itself when they're used up
      () => undefined,
    );
    return () => {
      waits = false;
    };
  }, [asking, trip.id]);
  const noneLeft = left === 0;

  const toggle = (title: string) => {
    const next = new Set(chosen);
    if (!next.delete(title)) next.add(title);
    setChosen(next);
    setFailed((was) => (was?.kind === 'limit' ? was : null));
  };
  const add = async () => {
    setFailed(null);
    try {
      const backups = suggestions.filter((s) => chosen.has(s.title)).map(fromSuggestion);
      const { data } = await addBackups({ variables: { planId: plan.id, backups } });
      added.current = true;
      dropIdeas(key);
      onAdded(data?.addSuggestedBackups ?? [], () => {
        // asked again meanwhile: those count
        const now = keptIdeas.get(key);
        if (!now?.asking && !now?.ideas.length)
          keepIdeas(key, { ideas: suggestions, chosen, wishes: askedFor });
      });
    } catch (err) {
      setFailed({ kind: 'add', message: messageFromError(err, t.addFailed) });
    }
  };
  const ideas = replacing ? suggestions.filter((s) => chosen.has(s.title)) : suggestions;
  const listed = !choosing && ideas.length > 0;
  const askFailed = failed?.kind === 'add' ? null : failed;
  /** Nothing went wrong: the day's questions are used up, or nothing fits. */
  const quiet = askFailed && askFailed.kind !== 'error';
  /** What helps where asking the same again doesn't. */
  const wayOn =
    askFailed?.kind === 'limit'
      ? { label: t.writeOwn, onPress: onWrite }
      : askFailed?.kind === 'nothing'
        ? { label: t.changeSearch, onPress: () => setChoosing(true) }
        : undefined;
  const hour = hourOf(plan);
  const runningOut = left !== null && left <= FEW_QUESTIONS && (
    <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
      {t.questionsLeft(left)}
    </Text>
  );
  const large = isLargeText(useWindowDimensions().fontScale);

  return (
    <Sheet
      title={t.suggest}
      // what's being added would be saved anyway, and come back to a closed sheet
      onClose={() => !saving && onClose()}
      footer={
        choosing ? (
          <View style={{ gap: space.s }}>
            {suggestions.length > chosen.size && (
              <Text variant="meta" color={colors.inkSecondary}>
                {t.replaces}
              </Text>
            )}
            {noneLeft ? (
              <Button label={t.writeOwn} onPress={onWrite} />
            ) : (
              <Button
                testID="suggest-ideas"
                label={t.suggestSubmit}
                icon={<SparkleIcon size={18} color={colors.surface} />}
                onPress={submit}
              />
            )}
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
          // also while a change is tried again with nothing ticked, so Try again stays
          (listed || (askFailed?.instead && suggestions.length > 0)) && (
            <View style={{ gap: space.s }}>
              {failed ? (
                <Text
                  variant="ui"
                  color={quiet ? colors.inkSecondary : colors.negativeInk}
                  accessibilityRole="alert"
                >
                  {askFailed?.instead && askFailed.kind !== 'limit'
                    ? t.failedFor(failed.message)
                    : failed.message}
                </Text>
              ) : null}
              {/* Suggest others would ask for what's listed again */}
              {askFailed?.instead && !quiet && (
                <Button
                  variant="secondary"
                  label={asking ? common.tryingAgain : common.tryAgain}
                  busy={asking}
                  onPress={() => void ask(askFailed.wanted, true)}
                />
              )}
              {wayOn && (
                <Button
                  variant="secondary"
                  label={wayOn.label}
                  disabled={saving || asking}
                  onPress={wayOn.onPress}
                />
              )}
              {full && !saving ? (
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
          <Text variant="meta" color={colors.inkSecondary}>
            {t.byAi}
          </Text>
          {weather && (
            <IssueNotes
              issues={[
                {
                  message: t.indoors(weather.message),
                  blocking: false,
                  weather: weather.condition,
                },
              ]}
            />
          )}
          <View style={{ gap: space.s }}>
            <Text variant="strong">{t.feelLike}</Text>
            <View style={styles.kinds} role="group" aria-label={t.feelLike}>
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
            hint={t.noteHint}
            maxLength={WISH_NOTE_LENGTH}
            value={wishes.note}
            onChangeText={(note) => setWishes({ ...wishes, note: note.replace(/\n/g, ' ') })}
            // a long wish stays readable, and the keyboard's key still asks
            multiline
            submitBehavior="submit"
            style={styles.note}
            returnKeyType="done"
            onSubmitEditing={submit}
          />
          {runningOut}
        </>
      ) : (
        <View style={large ? undefined : styles.wanted}>
          <Text variant="meta" color={colors.inkSecondary} style={!large && { flex: 1 }}>
            {t.lookingFor(wishesText(askedFor, t), !!askedFor.indoors)}
          </Text>
          {/* when nothing fits, the button under that does the same */}
          {askFailed?.kind !== 'nothing' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t.changeWishes}${t.changeWishesOf}`}
              accessibilityState={{ disabled: saving || asking }}
              disabled={saving || asking}
              onPress={() => setChoosing(true)}
              style={({ pressed }) => [
                styles.change,
                large && styles.changeBelow,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text
                variant="ui"
                color={saving || asking ? colors.inkMuted : colors.accentStrong}
                style={{ fontFamily: font.bold }}
              >
                {t.changeWishes}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {!choosing && (asking || listed) ? (
        <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
          {listed && !replacing
            ? t.suggestHint(
                room,
                ideas.some((s) => s.place?.openThen),
                ideas.some((s) => !s.place && !s.onePlace),
              )
            : t.suggesting(plan.title)}
        </Text>
      ) : null}
      {asking && (!listed || replacing) && (
        <Text variant="meta" color={colors.inkSecondary}>
          {t.safeToClose}
        </Text>
      )}
      {(listed ? ideas : []).map((s) => {
        const on = chosen.has(s.title);
        const off = saving || (full && !on);
        const length = it.plan.duration(
          Math.floor((s.durationMinutes ?? 0) / 60),
          (s.durationMinutes ?? 0) % 60,
        );
        const meta = [s.location, awayText(s, t), s.durationMinutes && t.about(length)]
          .filter(Boolean)
          .join(' · ');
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
                <Text variant="meta" color={words}>
                  {s.why}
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
                    {checkText(s, hour, t)}
                  </Text>
                </View>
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
      {/* with nothing listed, Try again says that it's trying */}
      {asking && (!askFailed || suggestions.length > 0) ? (
        <>
          {listed && !replacing && (
            <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
              {`${t.suggesting(plan.title)} ${t.safeToClose}`}
            </Text>
          )}
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
        </>
      ) : null}
      {askFailed && !choosing && suggestions.length === 0 ? (
        // asking the same again helps neither of the quiet ones
        quiet ? (
          <View accessibilityRole="alert">
            <EmptyBlock message={askFailed.message} action={wayOn} />
          </View>
        ) : (
          <ErrorBlock message={askFailed.message} onRetry={() => ask(askFailed.wanted)} />
        )
      ) : null}
      {listed && !asking && !full && askFailed?.kind !== 'limit' && runningOut}
      {listed && !asking && !full && askFailed?.kind !== 'limit' && noneLeft && (
        <Button variant="secondary" label={t.writeOwn} disabled={saving} onPress={onWrite} />
      )}
      {listed && !asking && !full && askFailed?.kind !== 'limit' && !noneLeft && (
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
  changeBelow: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  // three lines, then it scrolls
  note: { maxHeight: 112, textAlignVertical: 'top' },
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
    borderColor: colors.inkMuted,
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
