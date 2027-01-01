import { useMutation } from '@apollo/client/react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { chipCls } from '../../components/chip';
import { CancelButton, Dialog } from '../../components/Dialog';
import { TextField } from '../../components/Fields';
import { CheckIcon, ExternalIcon, PinIcon, SparkleIcon } from '../../components/Icons';
import { ErrorState, Skeleton } from '../../components/States';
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
  WISH_NOTE_LENGTH,
  wishesInput,
  type Idea,
  type Wishes,
} from '../../lib/backups';
import { codeFromError, messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { whenText } from '../../lib/partOfDay';
import { useTrip } from '../../lib/trip';
import { durationText } from './planText';
import { AddBackupsDocument, SuggestBackupsDocument, type ItineraryActivity } from './queries';

/**
 * Asks what they feel like, then lists what the AI would do instead of the plan; the ones ticked become
 * its backups (rules §2 · 03 Backups).
 */
export function SuggestBackupsDialog({
  plan,
  day,
  onClose,
  onAdded,
}: {
  plan: ItineraryActivity;
  /** The id of its day. */
  day?: string;
  onClose: () => void;
  onAdded: (backups: { id: string; title: string }[]) => Promise<unknown>;
}) {
  const m = useMessages();
  const t = m.itinerary.backups;
  const [suggest] = useMutation(SuggestBackupsDocument);
  const [addBackups] = useMutation(AddBackupsDocument);
  const key = ideasKey(plan, day);
  const kept = keptIdeas.get(key);
  const [wishes, setWishes] = useState<Wishes>(kept?.wishes ?? NO_WISHES);
  /** What the ideas were asked for: the form can be changed and left again. */
  const [askedFor, setAskedFor] = useState(wishes);
  const [choosing, setChoosing] = useState(!kept?.ideas.length && !kept?.asking);
  const [asking, setAsking] = useState(!!kept?.asking);
  /** What's asked for is something else, so the ideas nobody ticked are on their way out. */
  const [replacing, setReplacing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<{
    message: string;
    asking: boolean;
    limit?: boolean;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<Idea[]>(kept?.ideas ?? []);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(kept?.chosen ?? new Set());
  const { trip } = useTrip();
  const id = useId();
  const room = MAX_BACKUPS - plan.backups.length;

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

  // what was pressed is gone once the form and the list trade places
  const lead = useRef<HTMLParagraphElement>(null);
  const was = useRef(choosing);
  useEffect(() => {
    if (was.current !== choosing) lead.current?.focus();
    was.current = choosing;
  }, [choosing]);

  const toggle = (title: string) => {
    const next = new Set(chosen);
    if (!next.delete(title)) next.add(title);
    setChosen(next);
  };
  const add = async () => {
    setSaving(true);
    setFailed(null);
    try {
      const backups = suggestions.filter((s) => chosen.has(s.title)).map(fromSuggestion);
      const { data } = await addBackups({ variables: { planId: plan.id, backups } });
      keptIdeas.delete(key);
      await onAdded(data?.addSuggestedBackups ?? []);
    } catch (err) {
      setFailed({ asking: false, message: messageFromError(err, t.addFailed) });
      setSaving(false);
    }
  };
  const full = chosen.size >= room;
  const ideas = replacing ? suggestions.filter((s) => chosen.has(s.title)) : suggestions;
  const listed = !choosing && ideas.length > 0;
  const wanted = [...askedFor.kinds.map((kind) => t.kinds[kind]), askedFor.note.trim()].filter(
    Boolean,
  );

  return (
    <Dialog
      open
      // a failure would be said in a closed list
      onClose={() => !saving && onClose()}
      title={t.suggestTitle}
      saving={saving}
      footer={
        choosing ? (
          <>
            {suggestions.length > 0 ? (
              <Button
                variant="secondary"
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
            <Button id="suggest-ideas" onClick={submit}>
              <SparkleIcon size={16} />
              {t.suggestSubmit}
            </Button>
          </>
        ) : (
          listed && (
            <>
              {failed ? (
                <p role="alert" className="w-full text-sm text-negative-ink">
                  {failed.message}
                </p>
              ) : (
                full && (
                  <p role="status" className="w-full text-meta text-ink-secondary">
                    {t.noMoreRoom(MAX_BACKUPS)}
                  </p>
                )
              )}
              <CancelButton disabled={saving} />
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
          <p ref={lead} tabIndex={-1} className="text-sm font-semibold outline-none">
            {t.insteadOf(plan.title, whenText(plan))}
          </p>
          {!choosing && (
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-meta text-ink-secondary">
                {t.lookingFor(wanted.join(', ') || null)}
              </p>
              <Button
                variant="ghost"
                className="-me-3 shrink-0 px-3 text-sm text-accent-strong!"
                disabled={saving || asking}
                aria-label={`${t.changeWishes}${t.changeWishesOf}`}
                onClick={() => setChoosing(true)}
              >
                {t.changeWishes}
              </Button>
            </div>
          )}
          {listed && <p className="text-meta text-ink-secondary">{t.suggestHint(room)}</p>}
          <p role="status" className={listed ? 'sr-only' : 'text-meta text-ink-secondary'}>
            {asking && t.suggesting(plan.title)}
          </p>
        </div>
        {choosing && (
          <>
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
            <TextField
              label={t.note}
              placeholder={t.notePlaceholder}
              dir="auto"
              maxLength={WISH_NOTE_LENGTH}
              value={wishes.note}
              onChange={(e) => setWishes({ ...wishes, note: e.target.value })}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                submit();
              }}
            />
          </>
        )}
        {listed && (
          <ul className="flex flex-col gap-2">
            {ideas.map((s, i) => {
              const on = chosen.has(s.title);
              const off = full && !on;
              const length = s.durationMinutes && t.about(durationText(s.durationMinutes));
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
                        <span className="text-xs">
                          {s.location && <bdi dir="auto">{s.location}</bdi>}
                          {s.location && length && ' · '}
                          {length}{' '}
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
                          {s.place ? t.onMap(s.place.openThen ?? null) : t.notOnMap}{' '}
                        </span>
                        <span className="text-meta">
                          <bdi dir="auto">{s.why}</bdi>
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
        {asking && !failed && (
          <div className="flex flex-col gap-2" aria-busy="true">
            <Skeleton className="h-28 rounded-control" />
            <Skeleton className="h-28 rounded-control" />
            <Skeleton className="h-28 rounded-control" />
          </div>
        )}
        {!choosing && failed?.asking && suggestions.length === 0 && (
          // the day's limit doesn't go away by trying again
          <ErrorState
            message={failed.message}
            onRetry={failed.limit ? undefined : () => ask(askedFor)}
          />
        )}
        {listed && !full && !failed?.limit && (
          <Button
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
