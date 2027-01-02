import { useMutation } from '@apollo/client/react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { chipCls } from '../../components/chip';
import { CancelButton, Dialog } from '../../components/Dialog';
import { TextAreaField } from '../../components/Fields';
import { CheckIcon, ExternalIcon, PinIcon, SparkleIcon } from '../../components/Icons';
import { EmptyState, ErrorState, RetryButton, Skeleton } from '../../components/States';
import { fetchStatus } from '../../lib/assistant';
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
  WISH_NOTE_LENGTH,
  wishesInput,
  wishesText,
  type AskFailure,
  type Idea,
  type Wishes,
} from '../../lib/backups';
import { codeFromError, messageFromError, reasonFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { whenText } from '../../lib/partOfDay';
import { useTrip } from '../../lib/trip';
import type { weatherFor } from '../../lib/weather';
import { IssueNotes } from './IssueNotes';
import { durationText } from './planText';
import { AddBackupsDocument, SuggestBackupsDocument, type ItineraryActivity } from './queries';

/**
 * Asks what they feel like, then lists what the AI would do instead of the plan; the ones ticked become
 * its backups (rules §2 · 03 Backups).
 */
export function SuggestBackupsDialog({
  plan,
  day,
  weather,
  onClose,
  onAdded,
  onWrite,
  onAnswered,
  returnFocus,
}: {
  plan: ItineraryActivity;
  /** The id of its day. */
  day?: string;
  /** What the forecast says about it; the AI is told too. */
  weather?: ReturnType<typeof weatherFor>;
  onClose: () => void;
  /** `putBack` keeps the ideas again, for Undo. */
  onAdded: (backups: { id: string; title: string }[], putBack: () => void) => Promise<unknown>;
  /** Adds one themselves instead. */
  onWrite: () => void;
  /** It was closed while it asked, and there's an answer: how many ideas, none when it failed, and what they're kept by. */
  onAnswered: (ideas: number, key: string) => void;
  returnFocus: () => HTMLElement | null | undefined;
}) {
  const m = useMessages();
  const t = m.itinerary.backups;
  const [suggest] = useMutation(SuggestBackupsDocument);
  const [addBackups] = useMutation(AddBackupsDocument);
  const key = ideasKey(plan, day);
  const kept = keptIdeas.get(key);
  const [wishes, setWishes] = useState<Wishes>(kept?.failure?.wanted ?? kept?.wishes ?? NO_WISHES);
  /** What the ideas were asked for: the form can be changed and left again. */
  const [askedFor, setAskedFor] = useState<Wishes>(kept?.wishes ?? NO_WISHES);
  const [choosing, setChoosing] = useState(!kept?.ideas.length && !kept?.asking && !kept?.failure);
  const [asking, setAsking] = useState(!!kept?.asking);
  /** What's asked for is something else, so the ideas nobody ticked are on their way out. */
  const [replacing, setReplacing] = useState(!!kept?.asking && !!kept.replacing);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<AskFailure | { kind: 'add'; message: string } | null>(
    kept?.failure ?? null,
  );
  /** What the last answer added to the list, and where there. */
  const [arrived, setArrived] = useState<{ n: number; at: number } | null>(null);
  const [suggestions, setSuggestions] = useState<Idea[]>(kept?.ideas ?? []);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(kept?.chosen ?? new Set());
  const { trip } = useTrip();
  const id = useId();
  const here = useRef(true);
  /** They're backups now: nothing is kept, also when a question still out is answered. */
  const added = useRef(false);
  const room = MAX_BACKUPS - plan.backups.length;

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
    setArrived(null);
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
        if (ideas) {
          setSuggestions(ideas);
          setArrived({ n: more.length, at: ideas.length - more.length });
          if (!openIdeas.has(key)) onAnswered(more.length, key);
        }
        setFailed(null);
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
      } else setArrived({ n: ideas.length, at: 0 });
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
    fetchStatus(trip.id).then(
      ({ remaining }) => waits && setLeft(remaining),
      // the API says so itself when they're used up
      () => undefined,
    );
    return () => {
      waits = false;
    };
  }, [asking, trip.id]);
  const noneLeft = left === 0;

  // what was pressed is gone once the form and the list trade places
  const lead = useRef<HTMLParagraphElement>(null);
  const was = useRef(choosing);
  useEffect(() => {
    if (was.current !== choosing) lead.current?.focus();
    was.current = choosing;
  }, [choosing]);
  // nor is a button that asked, once there's an answer; new ideas come before Suggest others
  const [tries, setTries] = useState(0);
  const more = useRef<HTMLButtonElement>(null);
  const reason = useRef<HTMLDivElement>(null);
  const wasAsking = useRef(asking);
  useEffect(() => {
    const answered = wasAsking.current && !asking;
    wasAsking.current = asking;
    if (!answered || choosing) return;
    const on = document.activeElement;
    const lost = !on || on === document.body || on instanceof HTMLDialogElement;
    if (!lost && on !== more.current) return;
    if (arrived) {
      const box = document.getElementById(`${id}${arrived.at}-box`);
      box?.focus();
      box?.closest('li')?.scrollIntoView?.({ block: 'nearest' });
    } else if (lost) (reason.current?.querySelector('button') ?? lead.current)?.focus();
  }, [asking, choosing, arrived, id]);
  // what came of it may be out of sight: more ideas are looked for under a long list
  const waiting = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (asking && !replacing) waiting.current?.scrollIntoView?.({ block: 'nearest' });
  }, [asking, replacing]);
  useEffect(() => {
    if (!asking && failed) reason.current?.scrollIntoView?.({ block: 'nearest' });
  }, [asking, failed]);

  const toggle = (title: string) => {
    const next = new Set(chosen);
    if (!next.delete(title)) next.add(title);
    setChosen(next);
    setFailed((was) => (was?.kind === 'limit' ? was : null));
  };
  const add = async () => {
    setSaving(true);
    setFailed(null);
    try {
      const backups = suggestions.filter((s) => chosen.has(s.title)).map(fromSuggestion);
      const { data } = await addBackups({ variables: { planId: plan.id, backups } });
      added.current = true;
      dropIdeas(key);
      await onAdded(data?.addSuggestedBackups ?? [], () => {
        // asked again meanwhile: those count
        const now = keptIdeas.get(key);
        if (!now?.asking && !now?.ideas.length)
          keepIdeas(key, { ideas: suggestions, chosen, wishes: askedFor });
      });
    } catch (err) {
      setFailed({ kind: 'add', message: messageFromError(err, t.addFailed) });
      setSaving(false);
    }
  };
  const full = chosen.size >= room;
  const ideas = replacing ? suggestions.filter((s) => chosen.has(s.title)) : suggestions;
  const listed = !choosing && ideas.length > 0;
  const askFailed = failed?.kind === 'add' ? null : failed;
  /** Nothing went wrong: the day's questions are used up, or nothing fits. */
  const quiet = askFailed && askFailed.kind !== 'error';
  /** What helps where asking the same again doesn't. */
  const wayOn =
    askFailed?.kind === 'limit' ? (
      <Button variant="secondary" onClick={onWrite}>
        {t.writeOwn}
      </Button>
    ) : (
      askFailed?.kind === 'nothing' && (
        <Button variant="secondary" disabled={saving || asking} onClick={() => setChoosing(true)}>
          {t.changeSearch}
        </Button>
      )
    );
  /** With ideas listed: said where it was asked, at the top for something else, under them for more. */
  const askFailure = !choosing && askFailed && suggestions.length > 0 && (
    <div ref={reason} className="flex flex-wrap items-center justify-between gap-2">
      <p
        key={tries}
        role="alert"
        className={`min-w-[min(10rem,100%)] flex-1 text-sm wrap-anywhere ${quiet ? 'text-ink-secondary' : 'text-negative-ink'}`}
      >
        {askFailed.instead && askFailed.kind !== 'limit'
          ? t.failedFor(askFailed.message)
          : askFailed.message}
      </p>
      {wayOn}
      {/* Suggest others would ask for what's listed again */}
      {askFailed.instead && !quiet && (
        <RetryButton
          onRetry={() => ask(askFailed.wanted, true)}
          onTried={() => setTries((n) => n + 1)}
        />
      )}
    </div>
  );
  const hour = hourOf(plan);
  const runningOut = left !== null && left <= FEW_QUESTIONS && (
    <p role="status" className="text-meta text-ink-secondary">
      {t.questionsLeft(left)}
    </p>
  );

  return (
    <Dialog
      open
      // a failure would be said in a closed list
      onClose={() => !saving && onClose()}
      title={t.suggest}
      returnFocus={returnFocus}
      saving={saving}
      footer={
        choosing ? (
          <>
            {suggestions.length > chosen.size && (
              <p className="w-full text-meta text-ink-secondary">{t.replaces}</p>
            )}
            {suggestions.length > 0 ? (
              <Button
                variant="secondary"
                className="max-sm:grow"
                onClick={() => {
                  setWishes(askedFor);
                  setChoosing(false);
                }}
              >
                {t.backToIdeas}
              </Button>
            ) : (
              <CancelButton />
            )}
            {noneLeft ? (
              <Button className="max-sm:grow" onClick={onWrite}>
                {t.writeOwn}
              </Button>
            ) : (
              <Button id="suggest-ideas" className="max-sm:grow" onClick={submit}>
                <SparkleIcon size={16} />
                {t.suggestSubmit}
              </Button>
            )}
          </>
        ) : (
          // also while a change is tried again with nothing ticked, so the buttons stay
          (listed || (askFailed?.instead && suggestions.length > 0)) && (
            <>
              {failed?.kind === 'add' && (
                <p role="alert" className="w-full text-sm wrap-anywhere text-negative-ink">
                  {failed.message}
                </p>
              )}
              {/* once they're in, the room that's left no longer counts them */}
              {full && !saving && (
                <p role="status" className="w-full text-meta text-ink-secondary">
                  {t.noMoreRoom(MAX_BACKUPS)}
                </p>
              )}
              {/* the ideas and the ticks are kept */}
              <CancelButton disabled={saving} label={m.common.close} />
              <Button
                disabled={chosen.size === 0 || chosen.size > room}
                // not disabled while it saves: that would drop the focus, also when it fails
                aria-busy={saving}
                onClick={() => !saving && void add()}
              >
                {saving ? m.itinerary.form.adding : t.addChosen(chosen.size)}
              </Button>
            </>
          )
        )
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1 wrap-anywhere">
          <p ref={lead} tabIndex={-1} className="rounded-chip text-sm font-semibold">
            {t.insteadOf(plan.title, whenText(plan))}
          </p>
          {choosing && <p className="text-meta text-ink-secondary">{t.byAi}</p>}
          {!choosing && (
            // with large text Change takes a line of its own
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <p className="min-w-[min(10rem,100%)] flex-1 text-meta text-ink-secondary">
                {t.lookingFor(wishesText(askedFor, t), !!askedFor.indoors)}
              </p>
              {/* when nothing fits, the button under that does the same */}
              {askFailed?.kind !== 'nothing' && (
                <Button
                  variant="ghost"
                  className={`-me-3 shrink-0 px-3 text-sm ${saving || asking ? '' : 'text-accent-strong!'}`}
                  disabled={saving || asking}
                  aria-label={`${t.changeWishes}${t.changeWishesOf}`}
                  onClick={() => setChoosing(true)}
                >
                  {t.changeWishes}
                </Button>
              )}
            </div>
          )}
          {listed && (
            <p className="text-meta text-ink-secondary">
              {t.suggestHint(
                room,
                ideas.some((s) => s.place?.openThen),
                ideas.some((s) => !s.place && !s.onePlace),
              )}
            </p>
          )}
          <p
            role="status"
            className={listed && !replacing ? 'sr-only' : 'text-meta text-ink-secondary'}
          >
            {asking
              ? t.suggesting(plan.title)
              : listed && arrived && t.arrived(arrived.n, arrived.at > 0)}
          </p>
          {asking && (!listed || replacing) && (
            <p className="text-meta text-ink-secondary">{t.safeToClose}</p>
          )}
        </div>
        {askFailed?.instead && askFailure}
        {choosing && (
          <>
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
            <div
              role="group"
              aria-labelledby={`${id}-kinds`}
              aria-describedby={`${id}-kinds-hint`}
              className="flex flex-col gap-1.5"
            >
              <p id={`${id}-kinds`} className="text-sm font-semibold">
                {t.feelLike}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ACTIVITY_KINDS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={wishes.kinds.includes(kind)}
                    onClick={() => setWishes(toggleKind(wishes, kind))}
                    className={chipCls(wishes.kinds.includes(kind))}
                  >
                    {t.kinds[kind]}
                  </button>
                ))}
              </div>
              <p id={`${id}-kinds-hint`} className="text-meta text-ink-muted">
                {t.feelLikeHint}
              </p>
            </div>
            <TextAreaField
              label={t.note}
              hint={t.noteHint}
              dir="auto"
              rows={1}
              className="field-sizing-content max-h-28 min-h-11 resize-none!"
              maxLength={WISH_NOTE_LENGTH}
              value={wishes.note}
              // one wish, not a letter: Enter asks, as in a field of one line
              onChange={(e) => setWishes({ ...wishes, note: e.target.value.replace(/\n/g, ' ') })}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                submit();
              }}
            />
            {runningOut}
          </>
        )}
        {listed && (
          <ul className="flex flex-col gap-2">
            {ideas.map((s, i) => {
              const on = chosen.has(s.title);
              const off = full && !on;
              const facts = [
                awayText(s, t),
                s.durationMinutes && t.about(durationText(s.durationMinutes)),
              ].filter(Boolean);
              return (
                <li
                  key={s.title}
                  className={`flex flex-col rounded-control border-[1.5px] ${
                    on
                      ? 'border-accent bg-accent-tint'
                      : off
                        ? 'border-border bg-surface-muted'
                        : 'border-border hover:border-border-input'
                  }`}
                >
                  <label className="flex min-h-14 items-start gap-3 px-3 pt-2.5">
                    <input
                      id={`${id}${i}-box`}
                      type="checkbox"
                      className="mt-0.5 size-5 shrink-0 accent-accent"
                      aria-labelledby={`${id}${i}`}
                      aria-describedby={`${id}${i}-about`}
                      checked={on}
                      disabled={saving || off}
                      onChange={() => toggle(s.title)}
                    />
                    <span className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
                      <span
                        id={`${id}${i}`}
                        className={`text-sm font-semibold ${off ? 'text-ink-muted' : ''}`}
                      >
                        <bdi dir="auto">{s.title}</bdi>
                      </span>
                      <span
                        id={`${id}${i}-about`}
                        className={`flex flex-col gap-0.5 ${off ? 'text-ink-muted' : 'text-ink-secondary'}`}
                      >
                        <span className="text-meta">
                          <bdi dir="auto">{s.why}</bdi>{' '}
                        </span>
                        <span className="text-xs">
                          {s.location && <bdi dir="auto">{s.location}</bdi>}
                          {s.location && facts.length > 0 && ' · '}
                          {facts.join(' · ')}{' '}
                        </span>
                        <span
                          className={`flex items-start gap-1 text-xs ${s.place ? 'font-semibold' : ''}`}
                        >
                          {s.place &&
                            (s.place.openThen ? (
                              <CheckIcon size={14} className="mt-px shrink-0" />
                            ) : (
                              <PinIcon size={14} className="mt-px shrink-0" />
                            ))}
                          {checkText(s, hour, t)}
                        </span>
                      </span>
                    </span>
                  </label>
                  {/* its own row, so looking it up never ticks it */}
                  <a
                    href={lookUpUrl(s, trip.destination)}
                    target="_blank"
                    rel="noreferrer"
                    className="ms-11 inline-flex min-h-11 items-center gap-1.5 self-start pe-3 text-sm font-bold text-accent-strong underline-offset-2 hover:underline"
                  >
                    {t.lookUp}
                    <ExternalIcon size={14} />
                    <span className="sr-only">
                      {t.forTitle(s.title)}
                      {m.itinerary.sheet.opensNewTab}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        {/* with nothing listed, Try again says that it's trying */}
        {asking && (!askFailed || suggestions.length > 0) && (
          <div ref={waiting} className="flex flex-col gap-2" aria-busy="true">
            {listed && !replacing && (
              <div className="text-meta text-ink-secondary">
                <p aria-hidden="true">{t.suggesting(plan.title)}</p>
                <p>{t.safeToClose}</p>
              </div>
            )}
            <Skeleton className="h-28 rounded-control" />
            <Skeleton className="h-28 rounded-control" />
            <Skeleton className="h-28 rounded-control" />
          </div>
        )}
        {!choosing &&
          askFailed &&
          suggestions.length === 0 &&
          // asking the same again helps neither of these
          (quiet ? (
            <div role="alert">
              <EmptyState title={askFailed.message} action={wayOn} />
            </div>
          ) : (
            <ErrorState message={askFailed.message} onRetry={() => ask(askFailed.wanted)} />
          ))}
        {!askFailed?.instead && askFailure}
        {listed && !full && askFailed?.kind !== 'limit' && runningOut}
        {listed && !full && askFailed?.kind !== 'limit' && noneLeft && (
          <Button variant="secondary" className="self-start" disabled={saving} onClick={onWrite}>
            {t.writeOwn}
          </Button>
        )}
        {listed && !full && askFailed?.kind !== 'limit' && !noneLeft && (
          <Button
            ref={more}
            variant="ghost"
            className="self-start px-3 text-sm text-accent-strong!"
            disabled={saving}
            // stays while it asks and when that fails, so the keyboard keeps its place
            aria-busy={asking}
            onClick={() => !asking && void ask(askedFor)}
          >
            <SparkleIcon size={16} />
            {t.suggestMore}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
