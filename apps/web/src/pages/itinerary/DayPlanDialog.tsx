import { useLazyQuery, useMutation } from '@apollo/client/react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { Skeleton } from '../../components/States';
import { Dialog } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import { BOOKING_TYPES, liveState, type AgendaState } from '../../lib/bookings';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { partLabel } from '../../lib/partOfDay';
import { legRoute, type DayRoute, type RoutePlace } from '../../lib/dayRoute';
import {
  adviceNotes,
  daySoon,
  orderAdvice,
  weatherAdvice,
  type TripForecast,
  type WeatherAdvice,
} from '../../lib/weather';
import type { GetAround, Pace } from '../../gql/graphql';
import { canArrange, getAroundLabel, paceLabel, timeRange } from './planText';
import { DayRouteLinks } from './DayRouteLinks';
import { ExternalIcon } from '../../components/Icons';
import { DayForecastLine } from './DayForecast';
import { DoneFold } from './DayParts';
import { IssueNotes } from './IssueNotes';
import { legEnds } from './legEnds';
import { StatePill } from './StatePill';
import {
  besidesTravel,
  bookedAbout,
  bookedLine,
  bookingsAmong,
  drivesRental,
  fixedBooking,
  lowerFirst,
  planClaims,
  stopEdit,
  stopFits,
  stopLength,
  stopWhen,
  suggestedAbout,
  undoOrder,
  wayText,
  whyNoArrange,
} from './stopText';
import type { DayBookingEntry } from './timeline';
import {
  ArrangeDayDocument,
  DayArrangementDocument,
  UndoArrangeDayDocument,
  type DayPlan,
  type PlanNote,
  type TravelLeg,
} from './queries';

type Stop = DayPlan['stops'][number];
type Issue = DayPlan['issues'][number];

interface Props {
  tripId: string;
  dayId: string;
  date: string | undefined;
  forecast: TripForecast;
  /** "Day 2 · Tue, Mar 2". */
  dayName: string;
  plan: DayPlan;
  /** The day's plans in their saved order, for Undo. */
  activities: readonly { id: string; startTime?: string | null; backups: readonly unknown[] }[];
  /** The day's bookings that no plan stands for (a show, a sight): fixed points of the day. */
  bookings: DayBookingEntry[];
  /** Where the group wakes up: the first travel row's other end. */
  stayPlace: RoutePlace | null;
  /** Where it sleeps, another one on a day it moves: the last travel row's. */
  home: { title: string; place?: RoutePlace | null } | null;
  moves: boolean;
  /** In the small hours of today: the way to last night's stay. */
  lastNight: DayRoute | null;
  /** The day in Google Maps, for what the viewer is joining. */
  route: { route: DayRoute; out: string[] } | null;
  pace: Pace;
  getAround: GetAround;
  canEdit: boolean;
  /** More than one person on the trip: a new order is theirs too. */
  group: boolean;
  /** "HH:MM" when the day is today, else null. */
  now: string | null;
  /** The plans that are over. */
  doneIds: ReadonlySet<string>;
  /** Today, where each plan (by id) and booking (by key) stands; empty on another day. */
  states: ReadonlyMap<string, AgendaState>;
  /** Opened with the suggested order (`?arrange=1`). */
  suggestAtOnce: boolean;
  onClose: () => void;
  /** Opens the edit form for a stop, over this plan. */
  onEdit: (activityId: string) => void;
  /** Opens a stop's sheet at its backups, or at Move to another day. */
  onOpen: (activityId: string, at: 'backups' | 'move') => void;
  onAddBackup: (activityId: string) => void;
  /** Called after a change, so the board and plans refetch. */
  onChanged: () => Promise<unknown>;
}

/**
 * The day plan (rules §2 · 03 Day plan): the day in time with travel between stops, what doesn't
 * work and why, per-stop timing, and "Arrange this day" with a preview before anything changes.
 */
export function DayPlanDialog({
  tripId,
  dayId,
  date,
  forecast,
  dayName,
  plan,
  activities,
  bookings,
  stayPlace,
  home,
  moves,
  lastNight,
  route,
  pace,
  getAround,
  canEdit,
  group,
  now,
  doneIds,
  states,
  suggestAtOnce,
  onEdit,
  onOpen,
  onAddBackup,
  onClose,
  onChanged,
}: Props) {
  const msgs = useMessages();
  const t = msgs.itinerary.dayPlan;
  const toast = useToast();
  const [loadArrangement, arrangement] = useLazyQuery(DayArrangementDocument, {
    fetchPolicy: 'network-only',
  });
  const [arrange, { loading: applying }] = useMutation(ArrangeDayDocument);
  const [undoArrange] = useMutation(UndoArrangeDayDocument);
  const [previewing, setPreviewing] = useState(false);
  const preview = previewing ? arrangement.data?.trip?.day?.arrangement : undefined;
  const dayIssues = plan.issues.filter((i) => !i.activityId);
  const editable = canEdit && !!date && date.slice(0, 10) >= forecast.now.today;
  const arrangeable = editable && canArrange(plan.stops);
  const noArrange = editable ? whyNoArrange(plan.stops) : null;
  const advice = date ? weatherAdvice(date, plan.stops, forecast) : null;

  /** The stops wait for it, so they don't move under a tap. */
  const soon = !!date && daySoon(date, forecast);

  const suggest = () => {
    setPreviewing(true);
    void loadArrangement({ variables: { tripId, dayId } });
  };
  const asked = useRef(!suggestAtOnce || !arrangeable);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    suggest();
  });

  // Focus follows the preview: into it when it opens, back to "Arrange this day" when it closes.
  const previewRef = useRef<HTMLElement>(null);
  const arrangeRef = useRef<HTMLButtonElement>(null);
  const wasPreviewing = useRef(false);
  useEffect(() => {
    if (preview) previewRef.current?.focus();
    else if (wasPreviewing.current) arrangeRef.current?.focus();
    wasPreviewing.current = Boolean(preview);
  }, [preview]);

  // The day's bookings sit among the stops by time, fixed, so a clash names something listed.
  const fixed = bookings.map(fixedBooking);
  const { before, after } = bookingsAmong(plan.stops, fixed);
  const { hasTravel, hasTypical } = planClaims(plan);
  const ends = legEnds(
    plan.stops,
    stayPlace,
    [...before, after].map((list) => list.length > 0),
  );
  // a travel row below that opens by bus or train
  const byTransit =
    plan.stops.some((x, i) => x.travel?.mode === 'TRANSIT' && ends.from[i] && x.activity.place) ||
    (plan.backToStay?.mode === 'TRANSIT' && ends.last && home?.place);

  /** What to do about the weather that falls on a plan: a backup, or another day. */
  const wayOut = ({ id, booking }: Stop['activity']) => {
    const backups = activities.find((a) => a.id === id)?.backups.length;
    return [
      backups
        ? { label: t.seeBackups(backups), onClick: () => onOpen(id, 'backups') }
        : canEdit && { label: msgs.itinerary.backups.add, onClick: () => onAddBackup(id) },
      // a booking's time is fixed
      canEdit &&
        !booking && { label: msgs.itinerary.moveToAnother, onClick: () => onOpen(id, 'move') },
    ].filter((a) => !!a);
  };
  const bookingRows = (list: typeof fixed) =>
    list.map(({ key, ...x }) => {
      const state = states.get(key);
      return { state, row: <BookingRow key={key} {...x} state={state} /> };
    });
  const rows = [
    ...plan.stops.flatMap((s, i) => {
      const { id } = s.activity;
      const state = states.get(id);
      const notes = adviceNotes(advice, id);
      return [
        ...bookingRows(before[i]!),
        {
          state,
          row: (
            <StopRow
              key={id}
              stop={s}
              state={state}
              from={ends.from[i] ?? null}
              first={i === 0}
              via={ends.via[i] ?? null}
              // a time that has passed is no advice
              ahead={!doneIds.has(id) && (!now || s.start >= now)}
              issues={[...besidesTravel(plan.issues).filter((x) => x.activityId === id), ...notes]}
              canEdit={canEdit}
              onEdit={() => onEdit(id)}
              wayOut={notes.length > 0 ? wayOut(s.activity) : []}
            />
          ),
        },
      ];
    }),
    ...bookingRows(after),
  ];
  // today it starts at what's on now or next
  const over = rows.filter((r) => r.state === 'done');
  const ahead = rows.filter((r) => r.state !== 'done');

  const apply = async () => {
    const undo = async (stops: ReturnType<typeof undoOrder>) => {
      try {
        await undoArrange({ variables: { dayId, stops } });
        await onChanged();
        toast(t.restored(dayName));
      } catch (err) {
        toast(messageFromError(err, t.restoreFailed), {
          action: { label: msgs.common.tryAgain, onAction: () => void undo(stops) },
        });
      }
    };
    try {
      const { data } = await arrange({ variables: { dayId } });
      const stops = undoOrder(activities, data?.arrangeDay.activities ?? []);
      await onChanged();
      toast(t.arranged(dayName), {
        action: { label: msgs.itinerary.sheet.undo, onAction: () => void undo(stops) },
      });
      onClose();
    } catch (err) {
      toast(messageFromError(err, t.arrangeFailed), 'error');
    }
  };

  return (
    <Dialog open onClose={onClose} title={t.title(dayName)} wide>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          {date && <DayForecastLine date={date} forecast={forecast} named />}
          <p className="text-meta text-ink-muted">
            {msgs.itinerary.plan.pace(paceLabel(pace))} · {getAroundLabel(getAround)}
            {drivesRental(plan, getAround) && t.withCar}
            {plan.freeFrom && t.freeFrom(plan.freeFrom)}
            {plan.freeUntil && t.freeUntil(plan.freeUntil)}
          </p>
        </div>

        {dayIssues.length > 0 && <IssueList issues={dayIssues} />}

        {!preview && arrangeable && (
          <div className="flex flex-col gap-1.5">
            <Button
              ref={arrangeRef}
              disabled={arrangement.loading}
              aria-describedby="arrange-why"
              onClick={suggest}
              className="self-start"
            >
              {arrangement.loading ? t.working : t.arrange}
            </Button>
            <p id="arrange-why" className="text-meta text-ink-muted">
              {t.arrangeWhy}
            </p>
          </div>
        )}
        {noArrange && <p className="text-meta text-ink-muted">{noArrange}</p>}
        {previewing && arrangement.error && (
          <p role="alert" className="text-sm text-attention-ink">
            {messageFromError(arrangement.error, t.betterFailed)}
          </p>
        )}

        {preview && (
          <ArrangementPreview
            ref={previewRef}
            better={preview.better}
            reason={preview.reason}
            plan={preview.plan}
            bookings={fixed}
            advice={date ? weatherAdvice(date, preview.plan.stops, forecast) : null}
            adviceBefore={advice}
            group={group}
            applying={applying}
            onApply={() => void apply()}
            onDismiss={() => setPreviewing(false)}
          />
        )}

        {/* a suggested order isn't the day yet, so it has no way through it */}
        {lastNight && !preview?.better && (
          <DayRouteLinks route={lastNight} out={[]} today on="plan" />
        )}
        {route &&
          !(lastNight && route.route.toStay && route.route.stops === 0) &&
          !preview?.better && (
            <div className="flex flex-col gap-1.5">
              <DayRouteLinks {...route} today={now !== null} on="plan" />
              {route.route.noTransit && byTransit && (
                <p className="text-meta text-ink-muted">{msgs.itinerary.route.byTransit}</p>
              )}
            </div>
          )}

        {/* "nothing to re-order" is a note above the day, never instead of it */}
        {!preview?.better && soon && (
          <div aria-busy="true" className="flex flex-col gap-2">
            <Skeleton className="h-24 rounded-card" />
            <Skeleton className="h-24 rounded-card" />
          </div>
        )}
        {!preview?.better && !soon && (
          <div className="flex flex-col gap-2">
            <DoneFold count={over.length}>
              <ol aria-label={msgs.itinerary.doneEarlier(over.length)}>{over.map((r) => r.row)}</ol>
            </DoneFold>
            {(ahead.length > 0 || plan.backToStay) && (
              <ol aria-label={t.inTimeOrder(dayName)} className="flex flex-col gap-0">
                {ahead.map((r) => r.row)}
                {plan.backToStay && (
                  <TravelRow
                    leg={plan.backToStay}
                    text={(moves ? t.toNextStay : t.backToStay)(
                      wayText(plan.backToStay, false, ends.lastVia),
                    )}
                    from={ends.last}
                    to={home?.place}
                    toName={home?.title ?? ''}
                  />
                )}
              </ol>
            )}
          </div>
        )}

        {(hasTravel || hasTypical) && (
          <p className="text-xs text-ink-muted">
            {hasTravel && (plan.travelEstimated ? t.travelEstimated : t.travelGoogle)}
            {hasTypical && t.typicalNote}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function IssueList({ issues }: { issues: Issue[] }) {
  return (
    <div
      className={`rounded-card border px-4 py-3 ${
        issues.some((i) => i.blocking)
          ? 'border-attention bg-tint-orange'
          : 'border-border bg-surface-column'
      }`}
    >
      <IssueNotes issues={issues} />
    </div>
  );
}

/** The way from one stop to the next: the whole row opens it in Google Maps, the way it says to go. */
function TravelRow({
  leg,
  text,
  from,
  to,
  toName,
}: {
  leg: TravelLeg;
  text: string;
  from: RoutePlace | null;
  to: RoutePlace | null | undefined;
  toName: string;
}) {
  const msgs = useMessages();
  const row = 'border-s-2 border-dashed border-border-input ps-4 text-meta text-ink-muted';
  if (!from || !to) return <li className={`flex min-h-9 items-center ${row}`}>{text}</li>;
  return (
    <li className={row}>
      <a
        href={legRoute(from, to, leg.mode)}
        target="_blank"
        rel="noreferrer"
        className="flex min-h-11 items-center justify-between gap-3 rounded-control pe-7 text-inherit no-underline hover:text-ink"
      >
        <span className="min-w-0">{text}</span>
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-bold text-accent-strong">
          {msgs.overview.directions}
          <ExternalIcon size={14} />
          <span className="sr-only">
            {msgs.itinerary.sheet.directionsFor(toName)}
            {msgs.itinerary.route.opensNewTab}
          </span>
        </span>
      </a>
    </li>
  );
}

function StopRow({
  stop: s,
  from,
  first,
  via,
  ahead,
  issues,
  canEdit,
  onEdit,
  state,
  wayOut,
}: {
  stop: Stop;
  state?: AgendaState;
  /** Where its travel row starts. */
  from: RoutePlace | null;
  first: boolean;
  /** The stop its travel is measured from, when a booking stands between. */
  via: string | null;
  ahead: boolean;
  issues: PlanNote[];
  canEdit: boolean;
  onEdit: () => void;
  /** What to do about the weather that falls on it. */
  wayOut: readonly { label: string; onClick: () => void }[];
}) {
  const it = useMessages().itinerary;
  const t = it.dayPlan;
  const live = liveState(state);
  const done = state === 'done';
  const blocked = issues.some((i) => i.blocking);
  const fits = stopFits(s, ahead, blocked);
  return (
    <>
      {s.travel && (
        <TravelRow
          leg={s.travel}
          text={wayText(s.travel, first, via)}
          from={from}
          to={s.activity.place}
          toName={s.activity.title}
        />
      )}
      <li
        className={`my-1 flex flex-col gap-1 rounded-card border bg-surface px-4 py-3 ${
          blocked ? 'border-attention' : 'border-border'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p
              className={`flex flex-wrap items-center gap-x-2 text-body font-extrabold figures ${
                done ? 'text-ink-muted' : 'text-accent-strong'
              }`}
            >
              <span>
                {done && <span className="sr-only">{it.doneSr}</span>}
                {stopWhen(s)}
                {fits && <span className="text-meta font-medium text-ink-muted"> · {fits}</span>}
              </span>
              {live && <StatePill state={live} part={s.activity.partOfDay} />}
            </p>
            <p
              className={`text-sm font-semibold text-balance wrap-anywhere ${done ? 'text-ink-muted' : ''}`}
            >
              <bdi dir="auto">{s.activity.title}</bdi>
            </p>
            <p className="text-meta text-ink-muted">{stopLength(s)}</p>
          </div>
          {canEdit && (
            <Button
              variant="ghost"
              className="-me-2 shrink-0 px-3 text-sm text-accent-strong!"
              onClick={onEdit}
            >
              {stopEdit(s, blocked)}
              <span className="sr-only">{t.editFor(s.activity.title)}</span>
            </Button>
          )}
        </div>
        <IssueNotes issues={issues} />
        {wayOut.length > 0 && (
          // under the note's words, past its icon
          <div className="-mb-2 flex flex-wrap gap-x-5 ps-5.5">
            {wayOut.map(({ label, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className="min-h-11 min-w-11 rounded-control text-start text-sm font-bold text-accent-strong hover:text-accent-hover"
              >
                {label}
                <span className="sr-only">{t.editFor(s.activity.title)}</span>
              </button>
            ))}
          </div>
        )}
      </li>
    </>
  );
}

function ArrangementPreview({
  ref,
  better,
  reason,
  plan,
  bookings,
  advice,
  adviceBefore,
  group,
  applying,
  onApply,
  onDismiss,
}: {
  ref: React.Ref<HTMLElement>;
  better: boolean;
  reason: string;
  plan: DayPlan;
  /** They keep their time, so the new order is read around them. */
  bookings: readonly Omit<ReturnType<typeof fixedBooking>, 'booking'>[];
  /** What the forecast says against the new times. */
  advice: WeatherAdvice | null;
  /** … and against the times they have now. */
  adviceBefore: WeatherAdvice | null;
  group: boolean;
  applying: boolean;
  onApply: () => void;
  onDismiss: () => void;
}) {
  const t = useMessages().itinerary.dayPlan;
  const toCheck = besidesTravel(plan.issues);
  const hasParts = plan.stops.some((s) => s.activity.partOfDay);
  const { before, after } = bookingsAmong(plan.stops, bookings);
  const { via } = legEnds(
    plan.stops,
    null,
    before.map((list) => list.length > 0),
  );
  const weather = orderAdvice(plan.stops, advice, adviceBefore);
  const row = (key: string, when: string, title: string, about: string, notes: PlanNote[] = []) => (
    <li key={key} className="flex items-baseline gap-3 text-sm">
      <span
        className={`shrink-0 font-bold text-accent-strong figures ${hasParts ? 'w-20' : 'w-12'}`}
      >
        {when}
      </span>
      <div className="min-w-0">
        <bdi dir="auto" className="font-semibold">
          {title}
        </bdi>
        {about && <span className="text-ink-muted"> · {about}</span>}
        <IssueNotes issues={notes} />
      </div>
    </li>
  );
  // one without a time has nothing to say about the order
  const bookingRows = (list: typeof after) =>
    list.map((b) => b.start && row(b.key, b.start, b.title, bookedAbout(b)));
  if (!better)
    return (
      <section
        ref={ref}
        tabIndex={-1}
        aria-label={t.arrange}
        className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface-column px-4 py-3"
      >
        <p className="text-sm">{reason}</p>
        <Button variant="secondary" onClick={onDismiss}>
          {t.done}
        </Button>
      </section>
    );
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={t.suggested}
      className="flex flex-col gap-3 rounded-card border border-accent-tint-border bg-accent-tint px-4 py-3"
    >
      <h3 className="text-body font-bold text-accent-deep">{reason}</h3>
      <IssueNotes issues={weather.all} />
      <ol className="flex flex-col gap-1.5">
        {plan.stops.map((s, i) => (
          <Fragment key={s.activity.id}>
            {bookingRows(before[i]!)}
            {row(
              s.activity.id,
              s.activity.partOfDay ? partLabel(s.activity.partOfDay) : s.start,
              s.activity.title,
              lowerFirst(suggestedAbout(s, i === 0, via[i] ?? null)),
              weather.of(s.activity.id),
            )}
          </Fragment>
        ))}
        {bookingRows(after)}
      </ol>
      {toCheck.length > 0 && (
        <p className="text-meta text-accent-ink-soft">
          {t.stillToCheck(toCheck.map((i) => i.message).join('; '))}
        </p>
      )}
      {group && <p className="text-meta text-accent-ink-soft">{t.forEveryone}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={applying} onClick={onApply}>
          {applying ? t.applying : t.useOrder}
        </Button>
        <Button variant="secondary" onClick={onDismiss}>
          {t.keepOrder}
        </Button>
      </div>
    </section>
  );
}

/** A booking on the day (a show, a sight): a fixed point in the day plan, not moved or retimed. */
function BookingRow({
  booking,
  start,
  end,
  title,
  detail,
  state,
}: {
  booking: DayBookingEntry['booking'];
  state?: AgendaState;
  start: string | null;
  end: string | null;
  title: string;
  detail: string | null;
}) {
  const t = BOOKING_TYPES[booking.type];
  const m = useMessages().itinerary;
  const live = liveState(state);
  const done = state === 'done';
  return (
    <li className="my-1 flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3">
      <p
        className={`flex flex-wrap items-center gap-x-2 text-body font-extrabold figures ${
          done ? 'text-ink-muted' : 'text-accent-strong'
        }`}
      >
        {done && <span className="sr-only">{m.doneSr}</span>}
        {start ? (end && end !== start ? timeRange(start, end) : start) : m.timeMissing}
        {live && <StatePill state={live} />}
      </p>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span
          className={`rounded-chip px-1.5 py-0.5 text-xs font-bold tracking-[0.04em] ${t.chip}`}
        >
          <span className="sr-only">{m.bookingSr(t.label)}</span>
          {t.code}
        </span>
        <bdi
          dir="auto"
          className={`min-w-0 text-balance wrap-anywhere ${done ? 'text-ink-muted' : ''}`}
        >
          {title}
        </bdi>
      </p>
      <p className="text-meta text-ink-muted">{bookedLine({ start, detail })}</p>
    </li>
  );
}
