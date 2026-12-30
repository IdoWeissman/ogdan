import { useMutation } from '@apollo/client/react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { CancelButton, Dialog } from '../../components/Dialog';
import { SparkleIcon } from '../../components/Icons';
import { ErrorState, Skeleton } from '../../components/States';
import type { SuggestBackupsMutation } from '../../gql/graphql';
import { fromSuggestion, MAX_BACKUPS } from '../../lib/backups';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { durationText } from './planText';
import { AddBackupsDocument, SuggestBackupsDocument, type ItineraryActivity } from './queries';

type Suggestion = SuggestBackupsMutation['suggestBackups'][number];

/** What the AI would do instead of the plan; the ones ticked become its backups (rules §2 · 03 Backups). */
export function SuggestBackupsDialog({
  plan,
  onClose,
  onAdded,
}: {
  plan: ItineraryActivity;
  onClose: () => void;
  onAdded: (backups: { id: string; title: string }[]) => Promise<unknown>;
}) {
  const m = useMessages();
  const t = m.itinerary.backups;
  const [suggest] = useMutation(SuggestBackupsDocument);
  const [addBackups] = useMutation(AddBackupsDocument);
  const [asking, setAsking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<{ message: string; asking: boolean } | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const room = MAX_BACKUPS - plan.backups.length;

  const ask = async () => {
    setAsking(true);
    // a question that failed is still said while it's tried again
    setFailed((was) => (was?.asking ? was : null));
    try {
      const besides = suggestions.map((s) => s.title);
      const { data } = await suggest({ variables: { planId: plan.id, besides } });
      setSuggestions((shown) => [...shown, ...(data?.suggestBackups ?? [])]);
      setFailed(null);
    } catch (err) {
      setFailed({ asking: true, message: messageFromError(err, t.suggestFailed) });
    } finally {
      setAsking(false);
    }
  };
  // each question costs money, so opening asks once, also when React mounts twice
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      await onAdded(data?.addBackups ?? []);
    } catch (err) {
      setFailed({ asking: false, message: messageFromError(err, t.addFailed) });
      setSaving(false);
    }
  };
  const full = chosen.size >= room;

  return (
    <Dialog
      open
      onClose={onClose}
      title={t.suggestTitle}
      saving={saving}
      footer={
        suggestions.length > 0 && (
          <>
            <CancelButton disabled={saving} />
            <Button disabled={saving || chosen.size === 0} onClick={() => void add()}>
              {saving ? m.itinerary.form.adding : t.addChosen(chosen.size)}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <p role="status" className="text-meta wrap-anywhere text-ink-secondary">
          {asking ? t.suggesting(plan.title) : suggestions.length > 0 && t.suggestHint}
        </p>
        {suggestions.length > 0 && (
          <ul className="flex flex-col gap-2">
            {suggestions.map((s) => {
              const on = chosen.has(s.title);
              const length = s.durationMinutes && t.about(durationText(s.durationMinutes));
              return (
                <li key={s.title}>
                  <label
                    className={`flex min-h-14 items-start gap-3 rounded-control border-[1.5px] px-3 py-2.5 ${
                      on
                        ? 'border-accent bg-accent-tint'
                        : 'border-border hover:border-border-input'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-5 shrink-0 accent-accent"
                      checked={on}
                      disabled={saving || (full && !on)}
                      onChange={() => toggle(s.title)}
                    />
                    <span className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
                      <span className="text-sm font-semibold">
                        <bdi dir="auto">{s.title}</bdi>
                      </span>
                      <span className="text-xs text-ink-secondary">
                        {s.location && <bdi dir="auto">{s.location}</bdi>}
                        {s.location && length && <span aria-hidden="true"> · </span>}
                        {length}
                      </span>
                      <span className="text-meta text-ink-secondary">
                        <bdi dir="auto">{s.why}</bdi>
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {asking && !failed && (
          <div className="flex flex-col gap-2" aria-busy="true">
            <Skeleton className="h-20 rounded-control" />
            <Skeleton className="h-20 rounded-control" />
            <Skeleton className="h-20 rounded-control" />
          </div>
        )}
        {full && !asking && (
          <p role="status" className="text-meta text-ink-secondary">
            {t.noMoreRoom(MAX_BACKUPS)}
          </p>
        )}
        {failed?.asking && <ErrorState message={failed.message} onRetry={ask} />}
        {failed && !failed.asking && (
          <p role="alert" className="text-sm text-negative-ink">
            {failed.message}
          </p>
        )}
        {suggestions.length > 0 && !full && !failed?.asking && (
          <Button
            variant="ghost"
            className="self-start px-3 text-sm text-accent-strong!"
            disabled={saving}
            // stays while it asks, so the keyboard keeps its place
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
