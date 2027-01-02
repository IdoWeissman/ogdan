import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { PageHeader } from '../components/Bits';
import { Button } from '../components/Button';
import { AlertIcon, CheckIcon, ChevronRightIcon, PlusIcon } from '../components/Icons';
import { Segmented } from '../components/Segmented';
import { useMaps } from '../lib/maps';
import { EmptyState, ErrorState, Skeleton } from '../components/States';
import { useToast } from '../components/Toast';
import { firstFreeSlot, nextFreeTime, type Fitting } from '../lib/activityForm';
import { backupsById, ideasKey, planAt } from '../lib/backups';
import { ignoreSecondTap } from '../lib/secondTap';
import { takeBackAll } from '../lib/importPlaces';
import { isOver, liveState, localTime } from '../lib/bookings';
import type { PlanTime } from '../lib/partOfDay';
import { messageFromError } from '../lib/errors';
import { formatDay, nowHHMM, todayIn } from '../lib/format';
import { messagesFor } from '../lib/i18n/messages';
import { asksWho } from '../lib/joining';
import { keepMine, keptMine } from '../lib/myPlans';
import { useMessages } from '../lib/language';
import { useNow } from '../lib/useNow';
import {
  adviceNotes,
  dayUnknown,
  rainyDay,
  weatherAdvice,
  type TripForecast,
  type WeatherAdvice,
} from '../lib/weather';
import { useMemberIndexOf, useTrip } from '../lib/trip';
import { useIsDesktop } from '../lib/useMediaQuery';
import { ActivityCard } from './itinerary/ActivityCard';
import { ActivityDialog } from './itinerary/ActivityDialog';
import { ActivityFormDialog } from './itinerary/ActivityFormDialog';
import { PickBackupDialog, type BackupActions } from './itinerary/Backups';
import { Board, type Column } from './itinerary/Board';
import { AwayLine, DoneFold, HiddenLine, NothingElse } from './itinerary/DayParts';
import { BookingCard, CarStrip, StayStrips } from './itinerary/DayBookings';
import { dayTitle } from './itinerary/days';
import { DayCheck } from './itinerary/DayCheck';
import { DayForecastLine } from './itinerary/DayForecast';
import { useTripForecast } from './itinerary/useTripForecast';
import { DayPlanDialog } from './itinerary/DayPlanDialog';
import { DayRouteLinks } from './itinerary/DayRouteLinks';
import { ImportPlacesDialog } from './itinerary/ImportPlacesDialog';
import { PlanningSettings } from './itinerary/PlanningSettings';
import { OutsideDatesNotice, OutsideTripBookings, TripDatesButton } from '../components/TripDates';
import {
  DayPlansDocument,
  ItineraryDocument,
  MoveActivityDocument,
  RemoveActivityDocument,
  RestoreActivityDocument,
  SetBackupForDocument,
  SwitchToBackupDocument,
  UNPLANNED,
  type Backup,
  type DayPlan,
  type ItineraryActivity,
  type PlanNote,
} from './itinerary/queries';
import { routeAfter } from '../lib/dayRoute';
import { homeOfNight, routeOfDay } from './itinerary/routeOfDay';
import { dayCheckNote } from './itinerary/stopText';
import {
  dayTimeline,
  doneActivityIds,
  dayRows,
  entryStates,
  entryKey,
  orderedActivities,
  shownBookings,
  visibleItems,
  withEnds,
} from './itinerary/timeline';
import { SuggestBackupsDialog } from './itinerary/SuggestBackupsDialog';
import { TripMap } from './itinerary/TripMap';
import { TripRibbon } from './itinerary/TripRibbon';

type Items = Record<string, string[]>;
/** What can be open, in the page's address. */
type OpenKey = 'activity' | 'edit' | 'add' | 'backup' | 'ideas' | 'suggest' | 'import';
const NONE = new Set<string>();

export function ItineraryPage() {
  const { trip, canEdit } = useTrip();
  const { itinerary: t, importPlaces: importText } = useMessages();
  const avatarIndex = useMemberIndexOf();
  const isDesktop = useIsDesktop();
  const undoAction = (onAction: () => void, label = t.sheet.undo) => ({
    label,
    undo: true,
    onAction,
  });
  /** Which backup each plan's card shows (BackupActions). */
  const [showing] = useState(() => new Map<string, string>());
  const toast = useToast();
  const { data, loading, error, refetch } = useQuery(ItineraryDocument, {
    variables: { id: trip.id },
  });
  // Plans (travel, opening hours) load after the board so it never waits on them.
  const plans = useQuery(DayPlansDocument, { variables: { id: trip.id }, skip: !data });
  const client = useApolloClient();
  const [move] = useMutation(MoveActivityDocument);
  const [remove, { loading: removing }] = useMutation(RemoveActivityDocument);
  const [restore] = useMutation(RestoreActivityDocument);
  const [switchPlan] = useMutation(SwitchToBackupDocument);
  const [switching, setSwitching] = useState<string | null>(null);
  const [setBackupFor] = useMutation(SetBackupForDocument);
  /** Local order while dragging / until the server confirms. */
  const [pending, setPending] = useState<Items | null>(null);
  const [removeFailed, setRemoveFailed] = useState<string | null>(null);
  const maps = useMaps();
  // Board or Map; kept in the URL so a link (or the back button) returns to the same view.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  /** Overview opened it, this many steps back: closing it goes back there. */
  const { sinceOverview = 0 } = (useLocation().state as { sinceOverview?: number } | null) ?? {};
  const since = (steps: number) => (steps ? { sinceOverview: steps } : null);
  const setParam = (change: (p: URLSearchParams) => unknown, steps = sinceOverview) =>
    setParams(
      (p) => {
        change(p);
        return p;
      },
      { replace: true, state: since(steps) },
    );
  // What's open is in the address too, so Back closes it: the opened activity, and the form that
  // edits one (over it, or over the day plan), adds one, or adds, picks or asks for a backup for one. The day
  // plan (`?plan=2026-12-22`) can be linked to, but adds no step to go back through.
  const openId = params.get('activity');
  const editId = canEdit ? params.get('edit') : null;
  /** Where the day plan or a link (`?activity=…&at=move`) opened a sheet, until something else opens. */
  const [startAt, setStartAt] = useState(() =>
    (['backups', 'move'] as const).find((at) => at === params.get('at')),
  );
  const show = (key: OpenKey, value: string, at?: typeof startAt) => {
    setStartAt(at);
    setParams(
      (p) => {
        p.set(key, value);
        p.delete('at');
        return p;
      },
      { state: since(sinceOverview && sinceOverview + 1) },
    );
  };
  const hide = (key: OpenKey) =>
    setParam(
      (p) => {
        p.delete(key);
        p.delete('at');
      },
      key === 'activity' ? 0 : sinceOverview,
    );
  const openDayPlan = (column: Column) => setParam((p) => p.set('plan', dayKey(column)));
  const hidePlan = () =>
    setParam((p) => {
      p.delete('plan');
      p.delete('arrange');
    });
  const addOn = (column: Column) => show('add', dayKey(column));
  const view = maps.mapEnabled && params.get('view') === 'map' ? 'map' : 'board';
  // The destination's clock, ticking: today's done / now / next move on their own (rules §2 · 03).
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const nowTime = nowHHMM(trip.timeZone, new Date(nowMs));
  const forecast = useTripForecast(trip, { today, time: nowTime });

  const { columns, serverItems, byId } = useMemo(() => {
    const tr = data?.trip;
    const byId = new Map<string, ItineraryActivity>();
    const serverItems: Items = {};
    const columns: Column[] = [];
    if (!tr) return { columns, serverItems, byId };
    const planOf = (id: string) => byId.get(id);
    if (tr.unplannedActivities.length) {
      columns.push({ id: UNPLANNED, label: t.unplanned, sublabel: t.noDayYet });
      tr.unplannedActivities.forEach((a) => byId.set(a.id, a));
      serverItems[UNPLANNED] = orderedActivities(
        tr.unplannedActivities.map((a) => a.id),
        planOf,
      );
    }
    for (const d of tr.days) {
      columns.push({
        id: d.id,
        label: t.dayN(d.position + 1),
        sublabel: formatDay(d.date),
        day: d,
        isToday: d.date.slice(0, 10) === today,
        isPast: d.date.slice(0, 10) < today,
      });
      d.activities.forEach((a) => byId.set(a.id, a));
      // Kept in the order the day shows them (time first), so drag positions line up.
      serverItems[d.id] = orderedActivities(
        d.activities.map((a) => a.id),
        planOf,
      );
    }
    return { columns, serverItems, byId };
  }, [data, today, t]);
  const planParam = params.get('plan');
  const planFor = columns.find((c) => dayKey(c) === planParam || c.id === planParam);
  const backupById = useMemo(() => backupsById(byId.values()), [byId]);

  const items = pending ?? serverItems;

  // My plans leaves out what the viewer said they're out of. The filter is there
  // wherever there's a group to split up, so it can be found before anyone says no.
  const isGroup = trip.members.length > 1;
  const outIds = useMemo(
    () =>
      new Set(
        [...byId.values()]
          .filter((a) => asksWho(a, trip.members.length) && a.viewerJoining === false)
          .map((a) => a.id),
      ),
    [byId, trip.members.length],
  );
  const [mineKept, setMineKept] = useState(() => keptMine(trip.id));
  const mine = isGroup && (params.get('mine') === '1' || mineKept);
  const setMine = (on: boolean) => {
    setMineKept(on);
    keepMine(trip.id, on);
    setParam((p) => (on ? p.set('mine', '1') : p.delete('mine')));
    // it said a plan is hidden
    if (!on) closeLeftOut.current?.();
  };
  const closeLeftOut = useRef<() => void>(undefined);
  const hidden = mine ? outIds : NONE;

  // Plans that are already over: their warnings no longer ask anything of anyone, so they drop
  // out of the day check, the cards and the day plan (rules §2 · 03 Day check).
  const doneIds = useMemo(() => {
    const done = new Set<string>();
    for (const col of columns) {
      if (!col.isToday && !col.isPast) continue;
      const entries = withEnds(
        dayTimeline(
          items[col.id] ?? [],
          (id) => byId.get(id),
          col.day ? shownBookings(col.day) : [],
        ),
        col.day,
        byId,
      );
      doneActivityIds(entries, entryStates(entries, col, nowTime)).forEach((id) => done.add(id));
    }
    return done;
  }, [columns, items, byId, nowTime]);

  /** A day's rows with their states, as the board and the phone's day show them. */
  const rowsOf = (col: Column, leftOut: ReadonlySet<string> = hidden) =>
    dayRows(
      withEnds(
        dayTimeline(
          items[col.id] ?? [],
          (id) => byId.get(id),
          col.day ? shownBookings(col.day) : [],
        ),
        col.day,
        byId,
      ),
      col,
      nowTime,
      outIds,
      leftOut,
    );
  /** Where today's plans and bookings stand, for the day plan: it shows the whole group's day. */
  const statesOf = (col: Column) =>
    new Map(
      col.isToday
        ? rowsOf(col, NONE).map(({ entry: e, state }) => [
            e.kind === 'booking' ? entryKey(e.entry) : e.id,
            // what's on without the viewer isn't their Now
            e.kind === 'activity' && outIds.has(e.id) && state !== 'done' ? 'ahead' : state,
          ])
        : [],
    );

  const { planByDay, adviceByDay, issuesById } = useMemo(() => {
    const adviceByDay = new Map<string, WeatherAdvice>();
    const planByDay = new Map<string, DayPlan>();
    const issuesById = new Map<string, PlanNote[]>();
    const past = new Set(columns.filter((c) => c.isPast).map((c) => c.id));
    for (const d of plans.data?.trip?.days ?? []) {
      const plan = {
        ...d.plan,
        issues: past.has(d.id)
          ? []
          : d.plan.issues.filter((i) => !i.activityId || !doneIds.has(i.activityId)),
      };
      planByDay.set(d.id, plan);
      const date = columns.find((c) => c.id === d.id)?.day?.date;
      const advice = date ? weatherAdvice(date, plan.stops, forecast) : null;
      if (advice) adviceByDay.set(d.id, advice);
      const notes: PlanNote[] = [
        ...plan.issues,
        ...plan.stops.flatMap((s) => adviceNotes(advice, s.activity.id)),
      ];
      for (const i of notes)
        if (i.activityId)
          issuesById.set(i.activityId, [...(issuesById.get(i.activityId) ?? []), i]);
    }
    return { planByDay, adviceByDay, issuesById };
  }, [plans.data, doneIds, columns, forecast]);
  const planSettings = plans.data?.trip;
  // The change is already saved when these run: a failed refresh must not read as a failed save.
  const refreshAll = () => Promise.allSettled([refetch(), plans.refetch()]);
  /** What had focus may have left the page with its card. */
  const keepFocus = () =>
    setTimeout(() => {
      if (document.activeElement !== document.body) return;
      const top = [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1);
      (top?.querySelector('button') ?? document.getElementById('main'))?.focus({
        preventScroll: true,
      });
    });
  // Plans just imported: the first is brought into view, wherever on the board their day is.
  const [imported, setImported] = useState<string[]>([]);
  const shownImport = useRef<string[]>(null);
  useEffect(() => {
    if (!imported.length || shownImport.current === imported) return;
    const first = document.querySelector(`[data-activity="${imported[0]}"]`);
    if (!first) return;
    shownImport.current = imported;
    first.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [imported, data]);

  const refreshBoard = async () => {
    void plans.refetch().catch(() => undefined);
    await refetch().catch(() => undefined);
    keepFocus();
  };

  /** Saved on today at a time that has passed: it goes straight into the folded "done earlier". */
  const foldsAway = (saved: { dayId: string; durationMinutes: number | null } & PlanTime) =>
    !!columns.find((c) => c.id === saved.dayId)?.isToday && isOver(saved, nowTime);
  // Show runs after the form has left the address, so it must change the address as it is then.
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  });
  const showPlan = (id: string) => ({
    action: { label: t.joining.show, onAction: () => showRef.current('activity', id) },
  });

  const columnOf = (activityId: string) =>
    columns.find((c) =>
      serverItems[c.id]?.includes(backupById.get(activityId)?.plan.id ?? activityId),
    );

  const moveTo = async (
    activityId: string,
    columnId: string,
    position: number,
    undoing = false,
  ) => {
    const from = columnOf(activityId);
    const at = from ? serverItems[from.id]!.indexOf(activityId) : 0;
    const to = columns.find((c) => c.id === columnId);
    const title = byId.get(activityId)?.title ?? '';
    try {
      await move({
        variables: {
          input: { activityId, dayId: columnId === UNPLANNED ? null : columnId, position },
        },
      });
      await refreshBoard();
      setPending(null);
      // A new order within a day shows by itself; a new day may be out of sight.
      if (from && from.id !== columnId)
        toast(
          columnId === UNPLANNED
            ? t.sheet.movedUnplanned(title)
            : t.sheet.moved(title, to ? dayTitle(to) : ''),
          undoing
            ? 'info'
            : {
                action: undoAction(() => void undoRef.current(activityId, from.id, at)),
              },
        );
    } catch (err) {
      setPending(null); // snap back to the server's order
      toast(messageFromError(err, t.moveFailed), 'error');
    }
  };

  // Undo runs after the refetch, so it must see the days as they are then, not as they were.
  const undoRef = useRef(moveTo);
  useEffect(() => {
    undoRef.current = (id, col, at) => moveTo(id, col, at, true);
  });

  const bringBack = async (a: ItineraryActivity) => {
    try {
      await restore({ variables: { activityId: a.id } });
      await refreshBoard();
      toast(t.sheet.restored(a.title));
    } catch (err) {
      toast(messageFromError(err, t.sheet.restoreFailed), 'error');
    }
  };
  /** Undo of Add. */
  const takeBack = async (...ids: string[]) => {
    const stayed = await takeBackAll(ids, (activityId) => remove({ variables: { activityId } }));
    await refreshBoard();
    // after View it's pressed on Proposals
    void client.refetchQueries({ include: 'active' });
    if (stayed) toast(messageFromError(stayed, t.sheet.removeFailed), 'error');
  };
  const removeActivity = async (a: ItineraryActivity) => {
    setRemoveFailed(null);
    try {
      await remove({ variables: { activityId: a.id } });
      hide('activity');
      await refreshBoard();
      const kept = a.backups.length;
      toast(kept ? t.backups.removedWith(a.title, kept) : t.sheet.removed(a.title), {
        action: undoAction(() => void bringBack(a)),
      });
    } catch (err) {
      setRemoveFailed(messageFromError(err, t.sheet.removeFailed));
    }
  };

  /** Does it instead of its plan, for everyone. */
  const doSwitch = async (id: string, done: () => void) => {
    const day = columnOf(id)?.id;
    setSwitching(id);
    try {
      await switchPlan({ variables: { activityId: id } });
      hide('activity');
      // it's the plan now: its card starts on it
      showing.delete(id);
      await refreshBoard();
      ignoreSecondTap();
      // what was pressed left with the old card
      setTimeout(() =>
        // its day, when My plans leaves the new one out
        (
          document.querySelector<HTMLElement>(`[data-activity="${id}"]`) ??
          document.querySelector<HTMLElement>(`[data-column="${day}"] h2`)
        )?.focus({ preventScroll: true }),
      );
      done();
    } catch (err) {
      toast(messageFromError(err, t.backups.switchFailed), 'error');
    } finally {
      setSwitching(null);
    }
  };
  /** Does `to` instead of `from`; Undo switches back. */
  const switchTo = (from: ItineraryActivity, to: Pick<Backup, 'id' | 'title'>) => {
    const back = () => void doSwitch(from.id, () => toast(t.backups.switched(from.title, isGroup)));
    return doSwitch(to.id, () =>
      toast(t.backups.switched(to.title, isGroup, from.booking && from.title), {
        action: undoAction(back, t.backups.undoSwitch),
      }),
    );
  };
  const backToIdeas = async (id: string) => {
    try {
      await setBackupFor({ variables: { activityId: id, planId: null } });
      await refreshBoard();
    } catch (err) {
      toast(messageFromError(err, t.sheet.removeFailed), 'error');
    }
  };
  const backupActions: BackupActions = {
    showing,
    switching,
    onOpen: (id) => show('activity', id),
    onSwitch: canEdit ? (plan, b) => void switchTo(plan, b) : undefined,
  };

  /**
   * Where a day's time list opens: after its last timed thing, or from now on today; with
   * `fitting`, at the first time with room for that plan.
   */
  const nearFor = (columnId: string, fitting?: Fitting) => {
    const col = columns.find((c) => c.id === columnId);
    const date = col?.day?.date.slice(0, 10);
    const timed = [
      ...(items[columnId] ?? []).map((id) => ({
        start: byId.get(id)?.startTime,
        minutes: byId.get(id)?.durationMinutes,
      })),
      ...(col?.day ? shownBookings(col.day) : []).map((e) => {
        const end = e.segment?.arriveLocal ?? e.booking.endLocal;
        return {
          start: e.time,
          end: e.kind === 'BOOKING' && end?.slice(0, 10) === date ? localTime(end) : null,
        };
      }),
    ];
    const now = col?.isToday ? nowTime : null;
    return (fitting && firstFreeSlot(timed, fitting, now)) ?? nextFreeTime(timed, now);
  };

  // Desktop: "Add activity" leads (placing things on days is what this screen is for), with
  // proposing an idea for a vote one step beside it. Phones keep the first screen for the day:
  // no instructions, and both actions sit under the day.
  const addTo =
    columns.find((c) => c.isToday) ?? columns.find((c) => c.id !== UNPLANNED) ?? columns[0];
  const settings = (
    <>
      {planSettings && (
        <PlanningSettings
          tripId={trip.id}
          pace={planSettings.pace}
          getAround={planSettings.getAround}
          canEdit={canEdit}
          onChanged={() => plans.refetch()}
          compact={!isDesktop}
        />
      )}
      <TripDatesButton compact={!isDesktop} />
    </>
  );
  const header = (
    <PageHeader
      title={t.title}
      subtitle={view === 'map' ? t.subtitleMap : t.subtitleBoard}
      subtitleClassName="max-lg:hidden"
      actions={
        !isDesktop ? (
          <>
            {settings}
            {/* in reach without scrolling past the day, whose own buttons are under it */}
            {canEdit && addTo && (
              <Button
                id="add-activity"
                className="size-11 shrink-0 px-0!"
                aria-label={t.addActivity}
                onClick={() => show('add', params.get('day') ?? dayKey(addTo))}
              >
                <PlusIcon />
              </Button>
            )}
          </>
        ) : canEdit && addTo ? (
          <>
            <Link to="../proposals" className={SECONDARY_LINK}>
              {t.proposeIdea}
            </Link>
            <Button variant="secondary" onClick={() => show('import', '')}>
              {importText.title}
            </Button>
            <Button onClick={() => addOn(addTo)}>
              <PlusIcon />
              {t.addActivity}
            </Button>
          </>
        ) : null
      }
    />
  );

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {header}
        {/* ribbon placeholder, so nothing shifts when the days arrive */}
        <Skeleton className={`-mb-2 rounded-card ${forecast.reaches ? 'h-[89px]' : 'h-[69px]'}`} />
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: isDesktop ? 4 : 1 }, (_, i) => (
            <div
              key={i}
              className="flex w-full flex-none flex-col gap-2.5 rounded-card bg-surface-column p-3 md:w-68"
            >
              <Skeleton className="h-6 w-24 rounded-control" />
              <Skeleton className="h-11 rounded-control" />
              <Skeleton className="h-23 rounded-card" />
              <Skeleton className="h-23 rounded-card" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (error)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <ErrorState message={t.loadFailed} onRetry={() => refetch()} />
      </div>
    );
  if (columns.length === 0)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState
          title={t.noDays}
          body={t.noDaysBody}
          action={
            <Link
              to="../proposals"
              className="flex min-h-11 items-center text-sm font-bold text-accent-strong"
            >
              {t.goToProposals}
            </Link>
          }
        />
      </div>
    );

  // Phones open on the day in the link (?day=2026-12-22, or unplanned), so Back and a shared link
  // return to it; else on today while the trip is on, otherwise on the first day.
  const dayParam = params.get('day');
  const linked = dayParam && columns.find((c) => dayKey(c) === dayParam || c.id === dayParam);
  // A link to an activity opens it over its own day; gone from the trip (someone else removed it),
  // there's nothing to show.
  const openedBackup = openId ? backupById.get(openId) : undefined;
  const opened = openId ? (byId.get(openId) ?? openedBackup?.activity) : undefined;
  const openedIn = opened && columnOf(opened.id);
  const pickedDay = linked
    ? linked.id
    : (columns.find((c) => c.isToday)?.id ??
      columns.find((c) => c.id !== UNPLANNED)?.id ??
      columns[0]!.id);
  const selectedDay = openedIn?.id ?? pickedDay;
  /** Closes the opened activity and stays on its day, where focus goes back to. */
  const closeActivity = () =>
    setParam((p) => {
      p.delete('activity');
      if (openedIn && openedIn.id !== pickedDay) p.set('day', dayKey(openedIn));
    }, 0);

  const minePill = isGroup && (
    <button
      id="my-plans"
      type="button"
      aria-pressed={mine}
      onClick={() => setMine(!mine)}
      className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold ${
        mine
          ? 'border-sign bg-sign text-white'
          : 'border-border-input bg-surface text-ink hover:bg-surface-muted'
      }`}
    >
      {mine && <CheckIcon size={16} />}
      {t.joining.mine}
    </button>
  );

  // The line it was pressed on goes away, so focus lands on the filter it turned off.
  const showHidden = () => {
    setMine(false);
    document.getElementById('my-plans')?.focus();
  };

  const importing = canEdit ? params.get('import') : null;
  const addParam = canEdit ? params.get('add') : null;
  const adding =
    addParam === null ? undefined : (columns.find((c) => dayKey(c) === addParam) ?? addTo);
  const editedBackup = editId ? backupById.get(editId) : undefined;
  const edited = editId ? (byId.get(editId) ?? editedBackup?.activity) : undefined;
  // someone else switched it meanwhile: what's typed goes to the plan there is now
  const switchedFrom = (id: string | null) => backupById.get(id ?? '')?.plan;
  const planIn = (key: 'backup' | 'ideas' | 'suggest') =>
    canEdit ? (byId.get(params.get(key) ?? '') ?? switchedFrom(params.get(key))) : undefined;
  const addingBackupTo = planIn('backup');
  const pickingFor = planIn('ideas');
  const canSuggest = data?.trip?.assistantEnabled;
  const suggestingFor = canSuggest ? planIn('suggest') : undefined;

  return (
    // room under the last card for a toast, which would cover the buttons just pressed
    <div className="flex flex-col gap-4 pb-24 md:gap-6 lg:pb-14">
      {header}

      <OutsideDatesNotice />

      {/* Phones keep the settings beside the title, so the day starts higher up. */}
      {(maps.mapEnabled || isDesktop || minePill) && (
        <div className="flex flex-wrap items-center gap-3">
          {maps.mapEnabled && (
            <Segmented
              label={t.view}
              value={view}
              onChange={(v) =>
                setParam((p) => (v === 'map' ? p.set('view', 'map') : p.delete('view')))
              }
              className="shrink-0 self-start"
              options={[
                { value: 'board', label: t.board },
                { value: 'map', label: t.map },
              ]}
            />
          )}
          {minePill}
          {isDesktop && (
            <div className="ms-auto flex min-w-0 flex-wrap items-center gap-2">{settings}</div>
          )}
        </div>
      )}

      {view === 'map' && maps.browserKey ? (
        <TripMap
          columns={columns}
          items={visibleItems(items, hidden)}
          byId={byId}
          browserKey={maps.browserKey}
          mapId={maps.mapId}
          todayId={columns.find((c) => c.isToday)?.id ?? null}
        />
      ) : isDesktop ? (
        <Board
          columns={columns}
          items={items}
          hidden={hidden}
          out={outIds}
          onShowHidden={showHidden}
          byId={byId}
          currency={trip.currency}
          avatarIndex={avatarIndex}
          canEdit={canEdit}
          onItemsChange={setPending}
          onMove={(id, col, pos) => void moveTo(id, col, pos)}
          onAdd={addOn}
          plans={planByDay}
          advice={adviceByDay}
          plansLoading={plans.loading}
          getAround={data?.trip?.getAround}
          destination={trip.destination}
          issuesById={issuesById}
          onOpenPlan={(c) => openDayPlan(c)}
          onOpen={(id) => show('activity', id)}
          backups={backupActions}
          nowTime={nowTime}
          forecast={forecast}
        />
      ) : (
        <MobileDayList
          columns={columns}
          items={items}
          hidden={hidden}
          out={outIds}
          onShowHidden={showHidden}
          byId={byId}
          selected={selectedDay}
          onSelect={(id) =>
            setParam((p) => p.set('day', dayKey(columns.find((c) => c.id === id)!)))
          }
          currency={trip.currency}
          avatarIndex={avatarIndex}
          canEdit={canEdit}
          onAdd={addOn}
          onImport={() => show('import', '')}
          plans={planByDay}
          advice={adviceByDay}
          plansLoading={plans.loading}
          getAround={data?.trip?.getAround}
          destination={trip.destination}
          issuesById={issuesById}
          onOpenPlan={(c) => openDayPlan(c)}
          onOpen={(id) => show('activity', id)}
          backups={backupActions}
          nowTime={nowTime}
          forecast={forecast}
        />
      )}

      <OutsideTripBookings />

      {planFor && planSettings && planByDay.get(planFor.id) && (
        <DayPlanDialog
          tripId={trip.id}
          dayId={planFor.id}
          date={planFor.day?.date}
          dayName={`${planFor.label} · ${planFor.sublabel}`}
          plan={planByDay.get(planFor.id)!}
          activities={planFor.day?.activities ?? []}
          bookings={planFor.day ? shownBookings(planFor.day) : []}
          stayPlace={planFor.day?.stay?.booking.place ?? null}
          home={(planFor.day?.nextStay ?? planFor.day?.stay)?.booking ?? null}
          moves={!!planFor.day?.nextStay}
          lastNight={
            planFor.isToday
              ? homeOfNight(
                  columns[columns.indexOf(planFor) - 1]?.day,
                  data?.trip?.days ?? [],
                  nowTime,
                  rowsOf(planFor),
                  trip.destination,
                )
              : null
          }
          route={routeOfDay({
            ...planFor,
            days: data?.trip?.days ?? [],
            rows: rowsOf(planFor),
            nowTime,
            planned: planByDay.get(planFor.id)!.stops,
            byId,
            outIds,
            getAround: data?.trip?.getAround,
            destination: trip.destination,
          })}
          pace={planSettings.pace}
          forecast={forecast}
          getAround={planSettings.getAround}
          canEdit={canEdit}
          group={trip.members.length > 1}
          now={planFor.isToday ? nowTime : null}
          doneIds={doneIds}
          states={statesOf(planFor)}
          onOpen={(id, at) => show('activity', id, at)}
          onAddBackup={(id) => show('backup', id)}
          onEdit={(id) => show('edit', id)}
          suggestAtOnce={params.get('arrange') === '1'}
          onClose={hidePlan}
          onChanged={refreshAll}
        />
      )}

      {opened && openedIn && (
        <ActivityDialog
          activity={opened}
          startAt={startAt}
          column={openedIn}
          columns={columns}
          forecast={forecast}
          // a backup is done at its plan's time, so the weather is the same
          issues={
            openedBackup
              ? issuesById.get(openedBackup.plan.id)?.filter((i) => i.weather)
              : issuesById.get(opened.id)
          }
          canEdit={canEdit}
          movable={canEdit && !openedBackup && !opened.booking && !doneIds.has(opened.id)}
          backupOf={openedBackup?.plan}
          backups={
            doneIds.has(openedBackup?.plan.id ?? opened.id)
              ? { ...backupActions, onSwitch: undefined }
              : backupActions
          }
          onInstead={
            openedBackup && canEdit && !doneIds.has(openedBackup.plan.id)
              ? () => void switchTo(openedBackup.plan, openedBackup.activity)
              : undefined
          }
          {...(canEdit &&
            !doneIds.has(opened.id) && {
              onAddBackup: () => show('backup', opened.id),
              onPickBackup: () => show('ideas', opened.id),
              onSuggestBackups: canSuggest ? () => show('suggest', opened.id) : undefined,
            })}
          onEdit={() => show('edit', opened.id)}
          onMove={(col) => {
            closeActivity();
            void moveTo(opened.id, col, (items[col] ?? []).length);
          }}
          onRemove={() => void removeActivity(opened)}
          removing={removing}
          failed={removeFailed}
          over={!!openedIn.isPast}
          returnFocus={() =>
            document.querySelector<HTMLElement>(`[data-column="${openedIn.id}"] h2`)
          }
          onClose={() => {
            setRemoveFailed(null);
            if (sinceOverview) return void navigate(-sinceOverview);
            closeActivity();
            // over the day plan, which shows it all the same
            if (hidden.has(opened.id) && !planFor)
              closeLeftOut.current = toast(t.joining.leftOut(opened.title), {
                action: { label: t.joining.show, onAction: showHidden },
              });
            keepFocus();
          }}
        />
      )}

      {edited && (
        <ActivityFormDialog
          activity={edited}
          backupOf={editedBackup?.plan}
          noRoom={!!edited.partOfDay && !!issuesById.get(edited.id)?.some((i) => i.blocking)}
          columns={columns}
          dayId={columnOf(edited.id)?.id ?? UNPLANNED}
          nearFor={nearFor}
          onClose={() => hide('edit')}
          onSaved={async (saved) => {
            await refreshBoard();
            hide('edit');
            if (!editedBackup && !edited.booking && !doneIds.has(edited.id) && foldsAway(saved))
              toast(t.form.savedOver, showPlan(saved.id));
            else toast(t.form.saved);
          }}
        />
      )}

      {addingBackupTo && (
        <ActivityFormDialog
          backupOf={addingBackupTo}
          columns={columns}
          dayId={columnOf(addingBackupTo.id)?.id ?? UNPLANNED}
          nearFor={nearFor}
          onClose={() => hide('backup')}
          onSaved={async (saved) => {
            await refreshBoard();
            hide('backup');
            toast(t.backups.added(saved.title), {
              action: undoAction(() => void takeBack(saved.id)),
            });
          }}
        />
      )}

      {pickingFor && (
        <PickBackupDialog
          plan={pickingFor}
          onClose={() => hide('ideas')}
          onAdd={() =>
            setParam((p) => {
              p.delete('ideas');
              p.set('backup', pickingFor.id);
            })
          }
          onPicked={async (idea) => {
            await refreshBoard();
            hide('ideas');
            toast(t.backups.added(idea.title), {
              action: undoAction(() => void backToIdeas(idea.id)),
            });
          }}
        />
      )}

      {suggestingFor && (
        <SuggestBackupsDialog
          // moved to another time, what was suggested no longer fits: it asks again
          key={ideasKey(suggestingFor, columnOf(suggestingFor.id)?.id)}
          day={columnOf(suggestingFor.id)?.id}
          plan={suggestingFor}
          onClose={() => hide('suggest')}
          onAdded={async (added) => {
            await refreshBoard();
            hide('suggest');
            const only = added.length === 1 && added[0];
            toast(only ? t.backups.added(only.title) : t.backups.addedMany(added.length), {
              action: undoAction(() => void takeBack(...added.map((b) => b.id))),
            });
          }}
        />
      )}

      {importing !== null && (
        <ImportPlacesDialog
          as="plans"
          days={data?.trip?.days ?? []}
          startDay={isDesktop ? undefined : selectedDay}
          startText={importing}
          onClose={() => hide('import')}
          returnFocus={() => document.getElementById('add-activity')}
          onAdded={({ ids, said, as, date }) => {
            void refreshBoard();
            setParam((p) => {
              p.delete('import');
              if (as === 'plans' && !isDesktop) p.set('day', date ?? UNPLANNED);
            });
            if (as === 'ideas')
              toast(said, {
                also: {
                  label: importText.view,
                  onAction: () =>
                    void navigate(`/trips/${trip.id}/proposals`, { state: { added: ids } }),
                },
                action: undoAction(() => void takeBack(...ids)),
              });
            else {
              setImported(ids);
              toast(said, { action: undoAction(() => void takeBack(...ids)) });
            }
          }}
        />
      )}

      {adding && (
        <ActivityFormDialog
          columns={columns}
          dayId={adding.id}
          onImport={
            isDesktop
              ? undefined
              : (title, dayId) =>
                  setParam((p) => {
                    const on = columns.find((c) => c.id === dayId);
                    if (on) p.set('day', dayKey(on));
                    p.delete('add');
                    p.set('import', title);
                  })
          }
          planAt={(columnId, time) => {
            const on = columns.find((c) => c.id === columnId)?.day;
            // without a day, nothing is on at the same time
            return (
              on &&
              planAt(
                (items[columnId] ?? []).flatMap((id) =>
                  doneIds.has(id) ? [] : (byId.get(id) ?? []),
                ),
                time,
                on.date.slice(0, 10),
              )
            );
          }}
          nearFor={nearFor}
          onClose={() => hide('add')}
          onSaved={async (saved) => {
            await refreshBoard();
            hide('add');
            const undo = {
              action: undoAction(() => void takeBack(saved.id)),
            };
            if (saved.asBackup) {
              toast(t.backups.added(saved.title), undo);
              return;
            }
            const col = columns.find((c) => c.id === saved.dayId);
            if (col && foldsAway(saved)) toast(t.form.addedOver(dayTitle(col)), showPlan(saved.id));
            else toast(t.form.added(col ? dayTitle(col) : t.unplanned), undo);
          }}
        />
      )}
    </div>
  );
}

/** A day in the page's address: its date, which stays right when days are added before it. */
const dayKey = (c: Column) => c.day?.date.slice(0, 10) ?? c.id;

interface MobileProps {
  columns: Column[];
  items: Items;
  /** My plans: activities left out of sight. */
  hidden: Set<string>;
  /** Activities the viewer said they're out of. */
  out: Set<string>;
  /** Turns My plans off. */
  onShowHidden: () => void;
  byId: Map<string, ItineraryActivity>;
  selected: string;
  onSelect: (id: string) => void;
  currency: string;
  avatarIndex: (userId: string) => number;
  canEdit: boolean;
  onAdd: (column: Column) => void;
  onImport: () => void;
  plans: Map<string, DayPlan>;
  advice: Map<string, WeatherAdvice>;
  plansLoading: boolean;
  getAround?: string;
  destination: string;
  issuesById: Map<string, PlanNote[]>;
  onOpenPlan: (column: Column) => void;
  onOpen: (activityId: string) => void;
  backups: BackupActions;
  /** "HH:MM" at the destination, for today's done / now / next. */
  nowTime: string;
  forecast: TripForecast;
}

const SECONDARY_LINK =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control border-[1.5px] border-border bg-surface px-5 text-body font-bold text-ink no-underline hover:border-border-input hover:text-ink';

/** "2 bookings · 3 activities" — every card on the day is counted. */
function dayCount(activities: number, bookings: number) {
  const t = messagesFor().itinerary;
  return [bookings ? t.bookings(bookings) : null, activities ? t.activities(activities) : null]
    .filter(Boolean)
    .join(' · ');
}

/** M1 — one day at a time with a day picker. Opening an activity moves it: no drag on phones. */
function MobileDayList({
  columns,
  items,
  hidden,
  out,
  onShowHidden,
  byId,
  selected,
  onSelect,
  currency,
  avatarIndex,
  canEdit,
  onAdd,
  onImport,
  plans,
  advice,
  plansLoading,
  getAround,
  destination,
  issuesById,
  onOpenPlan,
  onOpen,
  backups,
  nowTime,
  forecast,
}: MobileProps) {
  const {
    itinerary: t,
    importPlaces: { title: importPlacesTitle },
  } = useMessages();
  const column = columns.find((c) => c.id === selected)!;
  const bookings = column.day ? shownBookings(column.day) : [];
  const all = items[selected] ?? [];
  const ids = all.filter((id) => !hidden.has(id));
  const hiddenCount = all.length - ids.length;
  const rows = dayRows(
    withEnds(
      dayTimeline(all, (id) => byId.get(id), bookings),
      column.day,
      byId,
    ),
    column,
    nowTime,
    out,
    hidden,
  );
  const days = columns.flatMap((c) => c.day ?? []);
  const way = routeOfDay({
    ...column,
    days,
    rows,
    nowTime,
    byId,
    outIds: out,
    getAround,
    destination,
  });
  // Mid-trip the day leads with what's next: what's already over folds into one row.
  const folds = (r: (typeof rows)[number]) => !!column.isToday && r.state === 'done';
  const done = rows.filter(folds);
  const rest = rows.filter((r) => !folds(r));
  const lead = routeAfter(rest.map((r) => r.state)) + 1;

  const card = ({ entry: e, state: st }: (typeof rows)[number]) => {
    const state = liveState(st);
    if (e.kind === 'booking')
      return (
        <BookingCard key={entryKey(e.entry)} entry={e.entry} state={state} done={st === 'done'} />
      );
    const a = byId.get(e.id);
    if (!a) return null;
    if (st === 'now' && out.has(a.id))
      return <AwayLine key={e.id} title={a.title} end={e.end} onOpen={() => onOpen(a.id)} />;
    return (
      <ActivityCard
        key={e.id}
        activity={a}
        currency={currency}
        avatarIndex={avatarIndex(a.createdBy.id)}
        issues={issuesById.get(a.id)}
        state={state}
        done={st === 'done'}
        onOpen={() => onOpen(a.id)}
        backups={backups}
      />
    );
  };

  const before = columns[columns.indexOf(column) - 1]?.day;
  const home = column.isToday ? homeOfNight(before, days, nowTime, rows, destination) : null;
  const wayThrough = way && !(home && way.route.toStay && way.route.stops === 0) && (
    <div className="flex flex-col gap-1.5">
      <DayRouteLinks {...way} today={!!column.isToday} />
      {way.route.noTransit && (
        <p className="px-1 text-meta text-ink-muted">{t.route.byTransitPlans}</p>
      )}
    </div>
  );
  /** Said on today's link too: its row is below the cards. */
  const dayPlan = plans.get(column.id);
  const said =
    dayPlan &&
    dayCheckNote(
      dayPlan.stops,
      dayPlan.issues.filter((i) => !i.activityId || !hidden.has(i.activityId)),
      null,
    );
  const problem = said?.bad && [said.about, said.message].filter(Boolean).join(': ');
  const about: ReactNode = column.day && (
    <>
      {/* it sums up the group's day, so it doesn't fit a day with plans left out */}
      {all.length > 0 && hiddenCount === 0 && (
        <DayCheck
          plan={plans.get(column.id)}
          loading={plansLoading}
          advice={advice.get(column.id)}
          rain={rainyDay(column.day.date, dayPlan?.stops ?? [], forecast)}
          unknown={dayUnknown(column.day.date, forecast)}
          dayName={`${column.label}, ${column.sublabel}`}
          onOpen={() => onOpenPlan(column)}
        />
      )}
      {!column.isToday && wayThrough}
      <StayStrips day={column.day} />
      <CarStrip day={column.day} />
    </>
  );
  const left = <HiddenLine count={hiddenCount} onShow={onShowHidden} />;
  const empty = all.length === 0 && bookings.length === 0 && (
    <EmptyState title={t.nothingPlanned} body={t.nothingPlannedBody} />
  );
  const fold = <DoneFold count={done.length}>{done.map(card)}</DoneFold>;

  // Today leads with what's happening: now and next come right under the day, then the way
  // through the rest; what sums the day up goes after them. Any other day is read as a plan: how it holds together first.
  return (
    <div data-column={selected} className="flex flex-col gap-3">
      <TripRibbon
        columns={columns}
        items={visibleItems(items, hidden)}
        byId={byId}
        active={new Set([selected])}
        mode="select"
        forecast={forecast}
        onPick={onSelect}
      />
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 tabIndex={-1} className="rounded-control text-lg font-extrabold">
            {column.label} · {column.sublabel}
            {column.isToday && <span className="sr-only">{t.todaySuffix}</span>}
          </h2>
          {(ids.length > 0 || bookings.length > 0) && (
            <span className="text-meta text-ink-muted">
              {dayCount(ids.length, bookings.length)}
            </span>
          )}
        </div>
        {column.day && (
          <div
            className={`flex items-center justify-between gap-2 ${
              // beside the link it may take two lines on the narrowest phones
              column.isToday ? 'max-[359px]:min-h-10' : ''
            }`}
          >
            <DayForecastLine date={column.day.date} forecast={forecast} />
            {/* today its row comes after the cards, or is left out by My plans; 44px that take no room */}
            {column.isToday && !!plans.get(column.id)?.stops.length && (
              <button
                type="button"
                onClick={() => onOpenPlan(column)}
                className={`-my-3 ms-auto flex min-h-11 shrink-0 items-center gap-1 rounded-control text-meta font-bold ${
                  problem ? 'text-attention-ink' : 'text-accent-strong hover:text-accent-hover'
                }`}
              >
                {problem && <AlertIcon size={16} />}
                {t.app.dayPlan}
                {problem && <span className="sr-only">: {problem}</span>}
                <ChevronRightIcon size={16} />
              </button>
            )}
          </div>
        )}
      </div>
      {column.isToday ? (
        <>
          {home && <DayRouteLinks route={home} out={[]} today />}
          {rest.slice(0, lead).map(card)}
          {wayThrough}
          {rest.slice(lead).map(card)}
          {hidden.size > 0 && rest.length === 0 && !empty && <NothingElse />}
          {fold}
          {left}
          {empty}
          {about}
        </>
      ) : (
        <>
          {about}
          {empty}
          {rest.map(card)}
          {left}
        </>
      )}
      {canEdit && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onAdd(column)}
            className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-sign text-body font-bold text-white hover:bg-sign-raised"
          >
            <PlusIcon />
            {t.addActivity}
          </button>
          <Link
            to="../proposals"
            className="flex min-h-11 items-center justify-center text-sm font-bold text-accent-strong"
          >
            {t.orPropose}
          </Link>
          <button
            type="button"
            onClick={onImport}
            className="flex min-h-11 items-center justify-center text-sm font-bold text-accent-strong"
          >
            {importPlacesTitle}
          </button>
        </div>
      )}
    </div>
  );
}
