import { useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button, type ButtonProps } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  PlusIcon,
  SparkleIcon,
} from '../../components/Icons';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { MAX_BACKUPS } from '../../lib/backups';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { whenText } from '../../lib/partOfDay';
import { costText } from '../../lib/planCost';
import { useTrip } from '../../lib/trip';
import { ignoreSecondTap } from '../../lib/secondTap';
import { useIsDesktop } from '../../lib/useMediaQuery';
import { IssueNotes } from './IssueNotes';
import type { PlanNote } from './queries';
import {
  BackupIdeasDocument,
  SetBackupForDocument,
  type Backup,
  type ItineraryActivity,
} from './queries';

export interface BackupActions {
  onOpen: (backupId: string) => void;
  /** Does it instead of the plan; without it (viewers) backups can only be read. */
  onSwitch?: (plan: ItineraryActivity, backup: Backup) => void;
  /** The one being switched to, while that is saved. */
  switching: string | null;
  /** The backup each plan's card shows, for one that's drawn anew when the window gets wider. */
  showing?: Map<string, string>;
}

function InsteadButton({
  plan,
  backup: b,
  actions,
  ...rest
}: Pick<ButtonProps, 'variant' | 'className'> & {
  plan: ItineraryActivity;
  backup: Backup;
  actions: BackupActions;
}) {
  const t = useMessages().itinerary.backups;
  const words = actions.switching === b.id ? t.switching : t.instead;
  return (
    <Button
      {...rest}
      // not disabled: that would drop the focus, also when the switch fails
      aria-busy={!!actions.switching}
      aria-label={`${words}${t.forTitle(b.title)}`}
      onClick={() => !actions.switching && actions.onSwitch?.(plan, b)}
    >
      {words}
    </Button>
  );
}

/** "Belém · €12.00 pp" */
function BackupMeta({ backup: b }: { backup: Pick<Backup, 'location' | 'costPerPerson'> }) {
  const t = useMessages().itinerary;
  const { currency } = useTrip().trip;
  const cost = costText(b.costPerPerson, currency, t);
  if (!b.location && !cost) return null;
  return (
    // plain words, so they wrap at any text size
    <span className="block text-xs text-ink-muted">
      {b.location && (
        <bdi dir="auto" className="wrap-anywhere">
          {b.location}
        </bdi>
      )}
      {b.location && cost && ' · '}
      {cost && <span className="figures">{cost}</span>}
    </span>
  );
}

/** "Booked · SB-40718", on a backup the group switched away from: the best reason to switch back. */
function StillBooked({ backup: b }: { backup: Backup }) {
  const t = useMessages().itinerary;
  if (!b.booking) return null;
  return (
    <span className="block text-xs font-semibold wrap-anywhere text-ink-secondary">
      {[t.booked, b.booking.confirmationCode].filter(Boolean).join(' · ')}
    </span>
  );
}

/** Nobody in the group has checked it yet, which the rest of the group can't tell otherwise. */
function AiIdea({ backup: b }: { backup: Backup }) {
  const t = useMessages().itinerary.backups;
  if (!b.suggestedByAi) return null;
  return (
    <span className="flex items-center gap-1 text-xs font-semibold text-ink-secondary">
      <SparkleIcon size={12} className="shrink-0" />
      {b.openWhenAdded ? t.aiIdeaOpen : t.aiIdea}
    </span>
  );
}

/**
 * A plan's card content with its backups beside it (rules §2 · 03 Backups). Phones swipe between
 * them; on the board a sideways swipe already moves the days, so arrows do it there.
 */
export function BackupTrack({
  plan,
  actions,
  children,
}: {
  plan: ItineraryActivity;
  actions: BackupActions;
  /** The plan's own content: the first option. */
  children: ReactNode;
}) {
  const t = useMessages().itinerary.backups;
  const swipes = !useIsDesktop();
  const track = useRef<HTMLDivElement>(null);
  /** Null until someone moves: only then is what shows read out. */
  const [at, setAt] = useState<number | null>(() => {
    const i = plan.backups.findIndex((b) => b.id === actions.showing?.get(plan.id));
    return i < 0 ? null : i + 1;
  });
  /** Where a press is taking it: what it passes on the way doesn't count. */
  const heading = useRef<number | null>(null);
  const n = plan.backups.length;
  const shown = Math.min(at ?? 0, n);
  const backup = plan.backups[shown - 1];

  useEffect(() => {
    if (backup) actions.showing?.set(plan.id, backup.id);
    else actions.showing?.delete(plan.id);
  }, [actions.showing, backup, plan.id]);
  useLayoutEffect(() => {
    const [first, slide] = [track.current?.children[0], track.current?.children[at ?? 0]];
    if (at && first && slide)
      track.current?.scrollTo?.({
        left: (slide as HTMLElement).offsetLeft - (first as HTMLElement).offsetLeft,
        behavior: 'instant',
      });
    // only where it starts: later moves are `go`'s and the finger's
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (i: number) => {
    const el = track.current;
    const slides = el?.children;
    if (!el || !slides?.[i]) return;
    const [first, slide] = [slides[0] as HTMLElement, slides[i] as HTMLElement];
    // negative right to left, as scrollLeft is
    heading.current = i;
    // Do this instead appears under the finger that asked to see the backup
    if (swipes && shown === 0) ignoreSecondTap();
    el.scrollTo?.({ left: slide.offsetLeft - first.offsetLeft });
    setAt(i);
  };
  const onScroll = () => {
    const el = track.current;
    const [first, second] = [...(el?.children ?? [])] as HTMLElement[];
    const step = first && second ? Math.abs(second.offsetLeft - first.offsetLeft) : 0;
    if (!el || !step) return;
    const i = Math.min(n, Math.round(Math.abs(el.scrollLeft) / step));
    if (heading.current === null) setAt((was) => (i === (was ?? 0) ? was : i));
    else if (heading.current === i) heading.current = null;
  };
  const instead = backup && actions.onSwitch && (
    <InsteadButton
      plan={plan}
      backup={backup}
      actions={actions}
      className={
        // under the rest once large text leaves no room beside it
        swipes ? 'px-3! text-sm @min-[14rem]:shrink-0' : `px-2! text-sm ${BETWEEN}`
      }
    />
  );
  const when = whenText(plan);
  const only = n === 1 && shown === 0 ? t.named(plan.backups[0]!.title) : null;
  const next = only ?? (shown === 0 ? t.count(n) : shown === n ? t.backToPlan : t.nextOne);
  const slide = `flex flex-none snap-start flex-col gap-1 w-full`;

  return (
    <>
      <div
        ref={track}
        onScroll={onScroll}
        onTouchStart={() => (heading.current = null)}
        // room for the focus rings, which the scrolling would cut off
        className={`relative -m-1 flex snap-x overflow-y-hidden snap-mandatory scroll-p-1 gap-3 scroll-smooth p-1 motion-reduce:scroll-auto ${
          swipes ? 'overflow-x-auto pe-[52px] [scrollbar-width:none]' : 'overflow-x-hidden'
        }`}
      >
        <div className={`relative ${slide}`} inert={shown !== 0}>
          {children}
        </div>
        {plan.backups.map((b, i) => (
          <div
            key={b.id}
            inert={shown !== i + 1}
            className={`@container relative ${slide} rounded-control border-[1.5px] border-dashed border-ink-muted p-[10px]`}
          >
            {/* the hour stays while the options change */}
            <span className="flex min-h-7 flex-wrap items-center gap-x-2 text-xs font-bold text-ink-secondary">
              {when && (
                <span className="flex items-center gap-1.5 text-base font-extrabold text-accent-strong figures">
                  {/* large text needs its room */}
                  <ClockIcon size={14} className="shrink-0 @max-[8rem]:hidden" />
                  <span className="min-w-0 wrap-anywhere">{when}</span>
                </span>
              )}
              {t.nth(i + 1, n)}
            </span>
            <h4 className="text-sm leading-snug font-semibold text-balance wrap-anywhere">
              <button
                type="button"
                onClick={() => actions.onOpen(b.id)}
                className="text-start after:absolute after:inset-0 after:rounded-control focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent"
              >
                <bdi dir="auto">{b.title}</bdi>
              </button>
            </h4>
            <BackupMeta backup={b} />
            <StillBooked backup={b} />
            <AiIdea backup={b} />
            {b.description && (
              <p dir="auto" className="truncate text-xs text-ink-secondary rtl:text-right">
                {b.description}
              </p>
            )}
            {actions.onSwitch && plan.booking && (
              <p className="text-xs text-ink-secondary">{t.bookingStays(plan.title)}</p>
            )}
          </div>
        ))}
      </div>
      <span aria-live="polite" className="sr-only">
        {at !== null &&
          (backup ? `${t.nth(shown, n)}${t.forTitle(backup.title)}` : t.showsPlan(plan.title))}
      </span>
      {/* above the card's own button, so a second press on Do this instead doesn't open the card */}
      {swipes ? (
        <div className="@container relative z-10 -mb-1">
          <div
            // with large text the button takes a row of its own, whose room is kept from the start
            className={`flex flex-col gap-1 ${actions.onSwitch ? 'min-h-23' : 'min-h-11'} @min-[14rem]:min-h-11 @min-[14rem]:flex-row @min-[14rem]:items-center @min-[14rem]:justify-between @min-[14rem]:gap-2`}
          >
            <button
              type="button"
              aria-label={only ?? `${next}${t.forTitle(plan.title)}`}
              onClick={() => go(shown === n ? 0 : shown + 1)}
              className="flex min-h-11 min-w-0 items-center gap-2.5 text-start text-sm font-bold text-accent-strong"
            >
              <span aria-hidden="true" className="flex gap-1 max-[359px]:hidden">
                {Array.from({ length: n + 1 }, (_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full ${i === shown ? 'w-4 bg-accent' : 'w-1.5 bg-ink-muted'}`}
                  />
                ))}
              </span>
              <span className="line-clamp-2 min-w-0 wrap-anywhere @max-[14rem]:line-clamp-none">
                {next}
              </span>
            </button>
            {instead}
          </div>
        </div>
      ) : (
        <div className="@container relative z-10 mt-1 -mb-1 border-t border-border pt-1">
          <div className="flex flex-wrap items-center justify-between gap-1 @min-[13rem]:flex-nowrap">
            {/* aria-disabled, not disabled: focus stays where it is at either end */}
            <Arrow
              label={t.previousFor(plan.title)}
              off={shown === 0}
              onClick={() => go(shown - 1)}
            >
              <ChevronLeftIcon size={18} />
            </Arrow>
            {instead ?? (
              <span
                className={`flex min-h-11 items-center justify-center text-center text-xs font-bold text-ink-secondary ${BETWEEN}`}
              >
                <span className="line-clamp-2 min-w-0 wrap-anywhere @max-[13rem]:line-clamp-none">
                  {only ?? (shown === 0 ? t.plan(n) : t.nth(shown, n))}
                </span>
              </span>
            )}
            <Arrow label={t.nextFor(plan.title)} off={shown === n} onClick={() => go(shown + 1)}>
              <ChevronRightIcon size={18} />
            </Arrow>
          </div>
        </div>
      )}
    </>
  );
}

/** Between the arrows; under them once large text or a narrow column leaves no room there. */
const BETWEEN =
  'order-last w-full @min-[13rem]:order-none @min-[13rem]:w-auto @min-[13rem]:min-w-0 @min-[13rem]:flex-1';

function Arrow({
  label,
  off,
  onClick,
  children,
}: {
  label: string;
  off: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={off}
      onClick={() => !off && onClick()}
      // fixed, so both fit on one row at any text size
      className={`flex size-[44px] shrink-0 items-center justify-center rounded-control ${
        off ? 'cursor-default text-ink-muted' : 'text-accent-strong hover:bg-surface-muted'
      }`}
    >
      {children}
    </button>
  );
}

/** An opened plan's backups: open one, do it instead, or add another. */
export function BackupsSection({
  plan,
  notes,
  actions,
  onAdd,
  onPick,
  onSuggest,
}: {
  plan: ItineraryActivity;
  /** What its weather means for them. */
  notes: PlanNote[];
  actions: BackupActions;
  /** Without them (viewers, a plan that's over) nothing can be added. */
  onAdd?: () => void;
  onPick?: () => void;
  /** Without it the AI is off. */
  onSuggest?: () => void;
}) {
  const m = useMessages().itinerary;
  const t = m.backups;
  const isGroup = useTrip().trip.members.length > 1;
  if (plan.backups.length === 0 && !onAdd) return null;
  return (
    <section className="flex flex-col gap-2.5 border-t border-border pt-4">
      <div>
        <h3 className="text-body font-bold">{t.title}</h3>
        <p className="text-meta text-ink-secondary">
          {isGroup && actions.onSwitch ? `${t.hint} ${t.forEveryone}` : t.hint}
        </p>
      </div>
      {plan.backups.length > 0 && <IssueNotes issues={notes} />}
      {actions.onSwitch && plan.booking && plan.backups.length > 0 && (
        <p className="text-meta text-ink-secondary">{t.bookingStays(plan.title)}</p>
      )}
      {plan.backups.length > 0 && (
        <ul className="flex flex-col gap-2">
          {plan.backups.map((b, i) => (
            <li
              key={b.id}
              className="relative flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control border-[1.5px] border-dashed border-ink-muted px-3 py-2"
            >
              <span className="flex min-w-[min(8rem,100%)] flex-1 flex-col">
                <button
                  type="button"
                  data-backups-of={i === 0 ? plan.id : undefined}
                  onClick={() => actions.onOpen(b.id)}
                  className="min-h-11 text-start text-sm font-semibold wrap-anywhere after:absolute after:inset-0 after:rounded-control focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent"
                >
                  <bdi dir="auto">{b.title}</bdi>
                  <BackupMeta backup={b} />
                  <StillBooked backup={b} />
                  <AiIdea backup={b} />
                </button>
              </span>
              {actions.onSwitch && (
                <InsteadButton
                  plan={plan}
                  backup={b}
                  actions={actions}
                  variant="secondary"
                  className="relative z-10 px-3 text-sm"
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {onAdd &&
        (plan.backups.length >= MAX_BACKUPS ? (
          <p className="text-meta text-ink-secondary">{t.full(MAX_BACKUPS)}</p>
        ) : (
          <div className="flex flex-wrap gap-x-2 gap-y-1">
            <Button variant="secondary" className="px-3 text-sm" onClick={onAdd}>
              <PlusIcon size={16} />
              {t.add}
            </Button>
            {onSuggest && (
              <Button
                variant="secondary"
                className="px-3 text-sm"
                data-backups-of={plan.backups.length ? undefined : plan.id}
                onClick={onSuggest}
              >
                <SparkleIcon size={16} />
                {t.suggest}
              </Button>
            )}
            <Button variant="ghost" className="px-3 text-sm text-accent-strong!" onClick={onPick}>
              {m.pickFromIdeas}
            </Button>
          </div>
        ))}
    </section>
  );
}

/** The group's open ideas, one of which becomes a backup of the plan. */
export function PickBackupDialog({
  plan,
  onClose,
  onAdd,
  onPicked,
}: {
  plan: ItineraryActivity;
  onClose: () => void;
  /** Writes one instead. */
  onAdd: () => void;
  onPicked: (idea: { id: string; title: string }) => Promise<unknown>;
}) {
  const m = useMessages();
  const t = m.itinerary.backups;
  const { id } = useTrip().trip;
  const { data, loading, refetch } = useQuery(BackupIdeasDocument, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  const [setBackupFor] = useMutation(SetBackupForDocument);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const threshold = data?.trip?.voteThreshold ?? 0;
  // what the group wants most comes first
  const ideas = data?.trip && [...data.trip.proposals].sort((a, b) => b.voteCount - a.voteCount);
  const pick = async (idea: { id: string; title: string }) => {
    setSaving(true);
    setFailed(null);
    try {
      await setBackupFor({ variables: { activityId: idea.id, planId: plan.id } });
      await onPicked(idea);
    } catch (err) {
      setFailed(messageFromError(err, t.addFailed));
      setSaving(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t.pickTitle}>
      <div className="flex flex-col gap-3">
        {!ideas ? (
          loading ? (
            <div className="flex flex-col gap-2" aria-busy="true">
              <Skeleton className="h-14 rounded-control" />
              <Skeleton className="h-14 rounded-control" />
            </div>
          ) : (
            <ErrorState message={t.ideasFailed} onRetry={() => void refetch()} />
          )
        ) : ideas.length === 0 ? (
          <EmptyState
            title={t.noIdeas}
            body={t.noIdeasBody}
            action={<Button onClick={onAdd}>{t.add}</Button>}
          />
        ) : (
          <>
            <p className="text-meta text-ink-secondary">{t.pickHint}</p>
            <ul className="flex flex-col gap-2">
              {ideas.map((idea) => (
                <li key={idea.id}>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void pick(idea)}
                    className="flex min-h-14 w-full flex-col justify-center rounded-control border border-border px-3 py-2 text-start text-sm font-semibold hover:border-border-input hover:bg-bg disabled:text-ink-muted"
                  >
                    {/* the line starts where the page's do, whatever the title is written in */}
                    <span className="wrap-anywhere">
                      <bdi dir="auto">{idea.title}</bdi>
                    </span>
                    <BackupMeta backup={idea} />
                    <span className="text-xs font-semibold text-ink-secondary">
                      {idea.voteCount
                        ? m.proposals.seats(idea.voteCount, Math.max(threshold, idea.voteCount))
                        : m.proposals.noVotes}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {failed && (
          <p role="alert" className="text-sm text-negative-ink">
            {failed}
          </p>
        )}
      </div>
    </Dialog>
  );
}
