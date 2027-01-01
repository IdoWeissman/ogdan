import { useMutation } from '@apollo/client/react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { CancelButton, Dialog } from '../../components/Dialog';
import { ExternalIcon, SparkleIcon } from '../../components/Icons';
import { ErrorState, Skeleton } from '../../components/States';
import {
  fromSuggestion,
  ideasKey,
  keptIdeas,
  lookUpUrl,
  MAX_BACKUPS,
  type Idea,
} from '../../lib/backups';
import { codeFromError, messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { whenText } from '../../lib/partOfDay';
import { useTrip } from '../../lib/trip';
import { durationText } from './planText';
import { AddBackupsDocument, SuggestBackupsDocument, type ItineraryActivity } from './queries';

/** What the AI would do instead of the plan; the ones ticked become its backups (rules §2 · 03 Backups). */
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
  const [asking, setAsking] = useState(!kept);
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

  return (
    <Dialog
      open
      // a failure would be said in a closed list
      onClose={() => !saving && onClose()}
      title={t.suggestTitle}
      saving={saving}
      footer={
        suggestions.length > 0 && (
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
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1 wrap-anywhere">
          <p className="text-sm font-semibold">{t.insteadOf(plan.title, whenText(plan))}</p>
          {suggestions.length > 0 && (
            <p className="text-meta text-ink-secondary">{t.suggestHint(room)}</p>
          )}
          <p
            role="status"
            className={suggestions.length > 0 ? 'sr-only' : 'text-meta text-ink-secondary'}
          >
            {asking && t.suggesting(plan.title)}
          </p>
        </div>
        {suggestions.length > 0 && (
          <ul className="flex flex-col gap-2">
            {suggestions.map((s, i) => {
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
        {failed?.asking && suggestions.length === 0 && (
          // the day's limit doesn't go away by trying again
          <ErrorState message={failed.message} onRetry={failed.limit ? undefined : ask} />
        )}
        {suggestions.length > 0 && !full && !failed?.limit && (
          <Button
            variant="ghost"
            className="self-start px-3 text-sm text-accent-strong!"
            disabled={saving}
            // stays while it asks and when that fails, so the keyboard keeps its place
            aria-busy={asking}
            onClick={() => !asking && void ask()}
          >
            <SparkleIcon size={16} />
            {t.suggestMore}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
