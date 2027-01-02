import { useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { AgendaRow, AgendaSkeleton, splitCode } from '../../../../../src/components/AgendaRow';
import { Segmented } from '../../../../../src/components/Segmented';
import { AlertIcon, CheckIcon, ChevronRightIcon } from '../../../../../src/components/Icons';
import { AddPlanButton } from '../../../../../src/components/itinerary/AddPlanButton';
import {
  BackupsSection,
  BackupSwipe,
  PickBackupSheet,
  SetPlanBackupDocument,
  usePlaceAndCost,
} from '../../../../../src/components/itinerary/Backups';
import { SuggestBackupsSheet } from '../../../../../src/components/itinerary/SuggestBackupsSheet';
import { PlanForm } from '../../../../../src/components/itinerary/PlanForm';
import { dayTitle, UNPLANNED } from '../../../../../src/components/itinerary/planDays';
import { alreadyOver, type SavedPlan } from '../../../../../src/lib/alreadyOver';
import {
  DayForecastLine,
  useTripForecast,
} from '../../../../../src/components/itinerary/DayForecast';
import {
  DayCheck,
  DayCheckFailed,
  DayCheckLoading,
} from '../../../../../src/components/itinerary/DayCheck';
import { DoneFold } from '../../../../../src/components/itinerary/DoneFold';
import { MobileDayPlanDocument } from '../../../../../src/components/itinerary/dayPlan';
import { PlanSheet } from '../../../../../src/components/itinerary/PlanSheet';
import { usePlanActions } from '../../../../../src/components/itinerary/usePlanActions';
import { DayRouteLinks } from '../../../../../src/components/itinerary/DayRouteLinks';
import { DayStrips } from '../../../../../src/components/DayStrips';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { TOAST_BOTTOM, useToast } from '../../../../../src/components/Toast';
import {
  NearMissNotice,
  OutsideTripBookings,
  useRefetchTripDates,
} from '../../../../../src/components/TripDates';
import { TripMap } from '../../../../../src/components/TripMap';
import { TripRibbon, type RibbonDay } from '../../../../../src/components/TripRibbon';
import { graphql } from '../../../../../src/gql';
import type { ItineraryDaysQuery } from '../../../../../src/gql/graphql';
import { readPref, writePref } from '../../../../../src/lib/devicePrefs';
import { messageFromError } from '../../../../../src/lib/errors';
import { isLargeText } from '../../../../../src/lib/textScale';
import { formatDay, nowHHMM, todayIn } from '../../../../../src/lib/format';
import { dayStates } from '../../../../../src/lib/dayStates';
import { mapStops } from '../../../../../src/lib/mapStops';
import { nearFor } from '../../../../../src/lib/nearFor';
import {
  activityDirections,
  arrival,
  PART_OF_DAY,
  endsAt,
  asksWho,
  backupNotes,
  backupsById,
  hourOf,
  isOver,
  MAX_BACKUPS,
  type NewPlanTime,
  planAt,
  ideasKey,
  keptIdeas,
  slotOf,
  takesBackups,
  atTime,
  bookedPoint,
  bookingStop,
  dayFlight,
  dayRoute,
  departure,
  adviceNotes,
  dayUnknown,
  rainyDay,
  dayCheckNote,
  legAt,
  directions,
  liveState,
  MAX_STOPS,
  nameList,
  planStop,
  routeAfter,
  stillToGo,
  wayHome,
  weatherAdvice,
  weatherFor,
  whenText,
  type Ride,
  type RoutePoint,
} from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { useMessages } from '../../../../../src/lib/language';
import { useNow } from '../../../../../src/lib/useNow';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

export const ItineraryDaysDocument = graphql(`
  query ItineraryDays($id: ID!) {
    trip(id: $id) {
      id
      assistantEnabled
      getAround
      days {
        id
        date
        position
        activities {
          ...MobilePlan
        }
        stay {
          ...MobileStay
        }
        nextStay {
          ...MobileStay
        }
        carRental {
          day
          days
          isPickUp
          isDropOff
          booking {
            id
            title
            endLocal
          }
        }
        bookingEntries {
          kind
          time
          plan {
            id
          }
          booking {
            id
            type
            title
            endLocal
          }
          segment {
            id
            fromCode
            toCode
            arriveLocal
          }
        }
      }
      unplannedActivities {
        ...MobilePlan
      }
    }
  }

  fragment MobileStay on StayNight {
    night
    nights
    isCheckIn
    isCheckOut
    booking {
      id
      title
      location
      address
      place {
        ...MobilePlace
      }
    }
  }

  fragment MobilePlan on Activity {
    ...MobilePlanFields
    replacedBooking {
      id
      title
      confirmationCode
    }
    backups {
      ...MobilePlanFields
    }
  }

  fragment MobilePlanFields on Activity {
    id
    title
    description
    link
    location
    startTime
    partOfDay
    durationMinutes
    costPerPerson
    suggestedByAi
    openWhenAdded
    createdBy {
      id
      name
    }
    ...MobilePlanJoining
    place {
      ...MobilePlace
    }
    booking {
      id
      type
      confirmationCode
      location
      address
      startLocal
      endLocal
      segments {
        id
        fromCode
        fromName
        toCode
        toName
        departLocal
      }
      place {
        ...MobilePlace
      }
    }
  }

  fragment MobilePlace on Place {
    id
    googlePlaceId
    lat
    lng
  }
`);

/** The chosen day in time order, as the server lays it out (same order as the board). */
export const ItineraryAgendaDocument = graphql(`
  query ItineraryAgenda($id: ID!, $dayId: ID!) {
    trip(id: $id) {
      id
      agenda(dayId: $dayId) {
        kind
        time
        title
        subtitle
        booking {
          id
          type
          location
          address
          confirmationCode
          endLocal
          segments {
            id
            fromCode
            fromName
            toCode
            toName
            departLocal
            arriveLocal
          }
          place {
            ...MobilePlace
          }
        }
        activity {
          id
          durationMinutes
          partOfDay
          place {
            ...MobilePlace
          }
          booking {
            id
            place {
              ...MobilePlace
            }
          }
        }
      }
    }
  }
`);

export const SwitchPlanDocument = graphql(`
  mutation SwitchPlan($activityId: ID!) {
    switchToBackup(activityId: $activityId) {
      id
    }
  }
`);

type Days = NonNullable<ItineraryDaysQuery['trip']>['days'];
type Plan = Days[number]['activities'][number];
const NONE: ReadonlySet<string> = new Set();
/** What's on top of the day: an opened plan, its edit form, or a new plan. */
type Open =
  | ((
      | /** `atBackups`: back from adding one, or from the day plan's link to them. */
        { kind: 'plan'; id: string; atBackups?: boolean; atMove?: boolean }
        /** `time`: opened to change the time. */
      | { kind: 'edit'; id: string; time?: boolean }
      /** A new backup of this plan, one of the group's ideas, or the AI's. */
      | { kind: 'backup' | 'ideas'; id: string }
      /** `direct`: from a link, not from the plan's sheet, so closing it doesn't go there. */
      | { kind: 'suggest'; id: string; direct?: boolean }
    ) & {
      /** What opened it: closing the plan goes back there. */
      from?: 'overview' | 'plan';
    })
  | { kind: 'add' }
  | null;

const linkedOpen = (id: string, from?: string, at?: string): Open => ({
  kind: 'plan',
  id,
  atBackups: at === 'backups',
  atMove: at === 'move',
  from: from === 'overview' || from === 'plan' ? from : undefined,
});

/**
 * Itinerary on the phone (rules §2 · 03 and M1–M4): the trip ribbon picks the day, the day reads
 * as one timetable led by what's on now and next, and a plan opens to its details, Edit, Move and
 * Remove (no dragging on a phone).
 */
export default function ItineraryScreen() {
  const { trip, canEdit, viewerId } = useTrip();
  const it = useMessages().itinerary;
  const t = it.app;
  const toast = useToast();
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const nowTime = nowHHMM(trip.timeZone, new Date(nowMs));
  const { data, loading, refetch } = useQuery(ItineraryDaysDocument, {
    variables: { id: trip.id },
  });
  const days = useMemo(() => data?.trip?.days ?? [], [data]);
  const { forecast, refetch: refetchForecast } = useTripForecast(trip, {
    today,
    time: nowTime,
  });
  const unplanned = useMemo(() => data?.trip?.unplannedActivities ?? [], [data]);
  const [picked, setPicked] = useState<string>();
  // Opens on today while the trip is on, otherwise the first day.
  const dayId = (
    days.find((d) => d.id === picked) ??
    days.find((d) => d.date.slice(0, 10) === today) ??
    days[0]
  )?.id;
  const day = days.find((d) => d.id === dayId);

  const agendaQuery = useQuery(ItineraryAgendaDocument, {
    variables: { id: trip.id, dayId: dayId ?? '' },
    skip: !dayId,
  });
  const planQuery = useQuery(MobileDayPlanDocument, {
    variables: { id: trip.id, dayId: dayId ?? '' },
    skip: !dayId || !agendaQuery.data,
  });
  const [switchPlan] = useMutation(SwitchPlanDocument, { refetchQueries: 'active' });
  const [switching, setSwitching] = useState<string | null>(null);
  const [setBackupFor] = useMutation(SetPlanBackupDocument, { refetchQueries: 'active' });
  // A link can open a plan over the day (?activity=…), or the AI's backups for one (?suggest=…).
  const {
    activity,
    suggest,
    mine,
    day: linkedDay,
    from,
    at,
  } = useLocalSearchParams<{
    activity?: string;
    suggest?: string;
    /** 'overview' or 'plan' (the day plan) when a link there opened it. */
    from?: string;
    /** 'backups' opens the plan at them, 'move' with the days to move it to. */
    at?: string;
    mine?: string;
    /** Opens on that day: its id. */
    day?: string;
  }>();
  const [lastDay, setLastDay] = useState<string>();
  if (linkedDay !== lastDay) {
    setLastDay(linkedDay);
    if (linkedDay) setPicked(linkedDay);
  }
  const linkedPlan = suggest ?? activity;
  const fromLink = (id: string): Open =>
    suggest && canEdit
      ? { kind: 'suggest', id, direct: true, from: from === 'plan' ? from : undefined }
      : linkedOpen(id, from, at);
  const [open, setOpen] = useState<Open>(linkedPlan ? fromLink(linkedPlan) : null);
  const [lastLink, setLastLink] = useState(linkedPlan);
  /** Counts the links: each opens its plan anew, not with what the last one opened in its sheet. */
  const [links, setLinks] = useState(0);
  /** Counts the times Undo put the AI's ideas back, for a list that's open again. */
  const [putBacks, setPutBacks] = useState(0);
  /** What's there by the time the AI answers: what a plan's ideas are kept by, and an open form. */
  const latest = useRef<{ keyOf: (planId: string) => string | undefined; typing: boolean }>({
    keyOf: () => undefined,
    typing: false,
  });
  /** A link that names no day opens the plan over its own, as on the web, once the days are here. */
  const [toItsDay, setToItsDay] = useState(linkedDay ? undefined : linkedPlan);
  if (linkedPlan !== lastLink) {
    // the screen was already open when the link came
    setLastLink(linkedPlan);
    if (linkedPlan) {
      setOpen(fromLink(linkedPlan));
      setLinks(links + 1);
      if (!linkedDay) setToItsDay(linkedPlan);
    }
  }
  const navigation = useNavigation<{
    setParams: (p: {
      day?: string;
      activity?: string;
      suggest?: string;
      from?: string;
      at?: string;
    }) => void;
  }>();
  // it's open now: the same link pressed again is a new one
  useEffect(() => {
    if (linkedPlan)
      navigation.setParams({
        day: undefined,
        activity: undefined,
        suggest: undefined,
        from: undefined,
        at: undefined,
      });
  }, [navigation, linkedPlan]);
  const [showDone, setShowDone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [view, setView] = useState<'day' | 'map'>('day');
  // My plans leaves out what the viewer said they're out of. It's there wherever
  // there's a group to split up, so it can be found before anyone says no.
  const large = isLargeText(useWindowDimensions().fontScale);
  const [mineOn, setMineOn] = useState(mine === '1');
  const [lastMine, setLastMine] = useState(mine);
  if (mine !== lastMine) {
    // the screen was already open when the link came
    setLastMine(mine);
    if (mine === '1') setMineOn(true);
  }
  // Left on, it's on again the next time this trip opens.
  const mineKey = `my-plans-${trip.id}`;
  useEffect(() => {
    let live = true;
    void readPref(mineKey).then((kept) => live && kept === '1' && setMineOn(true));
    return () => {
      live = false;
    };
  }, [mineKey]);
  const closeLeftOut = useRef<() => void>(undefined);
  const chooseMine = (on: boolean) => {
    setMineOn(on);
    writePref(mineKey, on ? '1' : '0').catch(() => undefined);
    // it said a plan is hidden
    if (!on) closeLeftOut.current?.();
  };
  const placeAndCost = usePlaceAndCost();
  const isGroup = trip.members.length > 1;
  const mineShown = isGroup && mineOn;

  const plansById = useMemo(
    () => new Map([...days.flatMap((d) => d.activities), ...unplanned].map((a) => [a.id, a])),
    [days, unplanned],
  );
  const backupById = useMemo(() => backupsById(plansById.values()), [plansById]);
  const outIds = useMemo(
    () =>
      new Set(
        [...plansById.values()]
          .filter((a) => asksWho(a, trip.members.length) && a.viewerJoining === false)
          .map((a) => a.id),
      ),
    [plansById, trip.members.length],
  );
  const hidden = mineShown ? outIds : NONE;

  const ribbon: RibbonDay[] = useMemo(
    () =>
      days.map((d) => {
        // Same marks as the web ribbon: every plan, plus booking entries no plan already stands
        // for, a car's pick-up and return included (stays show as nights, not marks).
        const entries = [
          ...d.bookingEntries
            .filter(
              (e) =>
                (e.kind === 'BOOKING' || e.kind === 'PICK_UP' || e.kind === 'DROP_OFF') && !e.plan,
            )
            .map((e) => ({ kind: 'booking' as const, time: e.time ?? '99:99', tie: 1 })),
          ...d.activities
            .filter((a) => !hidden.has(a.id))
            .map((a) => ({
              kind: 'plan' as const,
              time: a.startTime ?? (a.partOfDay ? PART_OF_DAY[a.partOfDay].sort : null) ?? '99:99',
              // the order the day itself shows (the server's inOrder)
              tie: !a.startTime && a.partOfDay ? 0 : 2,
            })),
        ].sort((a, b) => a.time.localeCompare(b.time) || a.tie - b.tie);
        return { id: d.id, date: d.date, position: d.position, marks: entries.map((e) => e.kind) };
      }),
    [days, hidden],
  );

  const dayOf = (planId: string) => days.find((d) => d.activities.some((a) => a.id === planId));
  const itsPlan = toItsDay && (backupById.get(toItsDay)?.plan.id ?? toItsDay);
  // just added, it may not be in the days kept from before
  if (itsPlan && days.length && (plansById.has(itsPlan) || !loading)) {
    setToItsDay(undefined);
    const its = dayOf(itsPlan);
    if (its && its.id !== dayId) setPicked(its.id);
  }
  const { moveTo, removePlan, removing, removeFailed, clearFailed, takeBack, undo } =
    usePlanActions({
      days,
      unplanned,
      today,
    });
  /** Saved on today at a time that has passed: it goes straight into the folded "done earlier". */
  const foldsAway = (saved: SavedPlan) => alreadyOver(saved, days, today, nowTime);
  const showPlan = (id: string) => ({
    action: {
      label: it.joining.show,
      onPress: () => {
        setOpen({ kind: 'plan', id });
        setToItsDay(id);
      },
    },
  });
  /** The plan just switched to: its row takes a screen reader's focus once it's there. */
  const arriving = useRef<string>(undefined);
  /** Does it instead of its plan, for everyone. */
  const doSwitch = async (id: string, done: () => void) => {
    setSwitching(id);
    try {
      await switchPlan({ variables: { activityId: id } });
      // only the plan it was pressed on: a form opened meanwhile stays
      setOpen((now) => (now?.kind === 'plan' ? null : now));
      arriving.current = id;
      // until the rows have traded places, a second press would switch again
      await Promise.allSettled([refetch(), dayId ? agendaQuery.refetch() : null]);
      done();
    } catch (err) {
      toast(messageFromError(err, it.backups.switchFailed), 'error');
    } finally {
      setSwitching(null);
    }
  };
  /** Does `to` instead of `from`; Undo switches back. */
  const switchTo = (from: Plan, to: { id: string; title: string }) => {
    const back = open?.kind === 'plan' && open.from === 'plan' ? openedDay?.id : undefined;
    return doSwitch(to.id, () => {
      if (back) openDayPlan(back);
      toast(
        it.backups.switched(to.title, isGroup, from.booking && from.title),
        undo(
          () => void doSwitch(from.id, () => toast(it.backups.switched(from.title, isGroup))),
          it.backups.undoSwitch,
        ),
      );
    });
  };
  const focusArrived = (id: string) => (row: ComponentRef<typeof View> | null) => {
    if (!row || arriving.current !== id) return;
    arriving.current = undefined;
    AccessibilityInfo.sendAccessibilityEvent(row, 'focus');
  };
  const refetchTripDates = useRefetchTripDates();
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetch(),
      dayId ? agendaQuery.refetch() : null,
      dayId ? planQuery.refetch() : null,
      refetchTripDates(),
      refetchForecast(),
    ]).catch(() => undefined);
    setRefreshing(false);
  };

  const fullAgenda = useMemo(() => agendaQuery.data?.trip?.agenda ?? [], [agendaQuery.data]);
  const agenda = fullAgenda.filter((a) => !a.activity || !hidden.has(a.activity.id));
  const hiddenCount = fullAgenda.length - agenda.length;
  const unplannedShown = unplanned.filter((a) => !hidden.has(a.id));
  const dayDate = day?.date.slice(0, 10);
  // Worked out from the whole day, so leaving a plan out of sight never changes another's state.
  const fullStates = dayStates(fullAgenda, dayDate, today, nowTime, outIds);
  const states = fullStates.filter((_, i) => agenda.includes(fullAgenda[i]!));
  const dayLabel = day ? t.dayLabel(day.position + 1, formatDay(day.date)) : t.noDaysYet;

  // The React Compiler memoizes this; a manual useMemo can't keep the day label's dependencies.
  const onMap = mapStops({
    dayLabel,
    agenda,
    // The day's stay, or the trip's first stay with a place: home base anchors the map.
    stay:
      (day?.stay?.booking.place ? day.stay.booking : null) ??
      days.map((d) => d.stay?.booking).find((b) => b?.place) ??
      null,
    ideas: unplannedShown,
  });

  // A row at a real place opens its details (App place details), over the day.
  const openPlace = (place: { id: string } | null | undefined, title: string) =>
    place
      ? () =>
          router.push({
            pathname: '/trips/[id]/itinerary/place/[placeId]',
            params: { id: trip.id, placeId: place.id, title },
          })
      : undefined;

  const near = nearFor({ days, open: { dayId, agenda: fullAgenda }, today, now: nowTime });

  const isToday = dayDate === today;
  // What's already over asks nothing of anyone (the web's day check).
  const doneIds = new Set(agenda.flatMap((a, i) => (states[i] === 'done' ? [a.activity?.id] : [])));
  const plan = planQuery.data?.trip?.day?.plan;
  const issues =
    dayDate && dayDate < today
      ? []
      : (plan?.issues ?? []).filter(
          // My plans: what's said about the whole day doesn't fit a day with plans left out
          (i) =>
            i.activityId
              ? !doneIds.has(i.activityId) && !hidden.has(i.activityId)
              : hiddenCount === 0,
        );
  const problems = issues.filter((i) => i.blocking);
  const said = plan && dayCheckNote(plan.stops, problems, null);
  /** Said on today's link too, as its row is below the plans: "Late walk: No time to get there". */
  const problem = said?.bad && [said.about, said.message].filter(Boolean).join(': ');
  const adviceOn = (stops: Parameters<typeof weatherAdvice>[1]) =>
    dayDate ? weatherAdvice(dayDate, stops, forecast) : null;
  const advice = adviceOn((plan?.stops ?? []).filter((s) => !hidden.has(s.activity.id)));
  /** On an opened plan, also one that My plans hides. */
  const openedAdvice = (id: string) => adviceNotes(adviceOn(plan?.stops ?? []), id);
  /** Its part of the day doesn't work out: the way on is another time. */
  const noRoomFor = (p: { id: string; partOfDay?: string | null }) =>
    !!p.partOfDay && problems.some((i) => i.activityId === p.id);
  const openDayPlan = (id = dayId ?? '') =>
    router.push({
      pathname: '/trips/[id]/itinerary/day/[dayId]',
      params: { id: trip.id, dayId: id },
    });
  const dayCheck = plan ? (
    <DayCheck
      plan={plan}
      issues={issues}
      advice={advice}
      rain={
        dayDate
          ? rainyDay(
              dayDate,
              plan.stops.filter((s) => !hidden.has(s.activity.id)),
              forecast,
            )
          : null
      }
      unknown={!!dayDate && dayUnknown(dayDate, forecast)}
      showsWholeDay={hiddenCount === 0}
      dayName={dayLabel}
      onOpen={() => openDayPlan()}
    />
  ) : (
    fullAgenda.some((a) => a.activity) &&
    (planQuery.loading ? (
      <DayCheckLoading />
    ) : (
      planQuery.error && <DayCheckFailed onRetry={() => void planQuery.refetch()} />
    ))
  );
  // The way through the day for the viewer: without what's over or on, and what they're out of.
  const routeStops: (RoutePoint | Ride)[] = [];
  const routeOut: string[] = [];
  const toGo = stillToGo(
    agenda.map((a, i) => ({
      state: states[i]!,
      out: !!a.activity && outIds.has(a.activity.id),
      part: a.activity?.partOfDay,
    })),
  );
  agenda.forEach((a, i) => {
    if (!toGo[i]) return;
    const next = states[i] === 'next';
    const plan = a.activity ? plansById.get(a.activity.id) : undefined;
    if (plan) {
      const { booking } = plan;
      const leg = booking && legAt(booking.segments, dayDate ?? '');
      const stop = planStop(
        plan,
        booking && departure(booking.type, leg),
        booking && arrival(booking.type, leg),
      );
      if (!outIds.has(plan.id)) routeStops.push(atTime(stop, a.time, next));
      else if (!('ride' in stop)) routeOut.push(plan.title);
      return;
    }
    // Where the group sleeps is the route's end; a car may go back somewhere else than its desk.
    if (!a.booking || (a.kind !== 'BOOKING' && a.kind !== 'PICK_UP')) return;
    const { type, segments } = a.booking;
    const leg = legAt(segments, dayDate ?? '', a.time);
    const stop = bookingStop(
      { ...a.booking, title: a.title },
      segments.length > 0,
      departure(type, leg),
      arrival(type, leg),
    );
    routeStops.push(atTime(stop, a.time, next));
  });
  // a free day has no way back either, until the evening
  const evening = isToday && nowTime >= PART_OF_DAY.EVENING.sort;
  const stayOf = (stay?: Days[number]['stay']) => stay && { ...stay, ...bookedPoint(stay.booking) };
  const route =
    dayDate && dayDate >= today && agendaQuery.data && (agenda.length > 0 || evening)
      ? dayRoute({
          stops: routeStops,
          stay: stayOf(day?.stay),
          nextStay: stayOf(day?.nextStay),
          flight: day && dayFlight(day, days),
          fromHere: isToday,
          getAround: data?.trip?.getAround,
          destination: trip.destination,
          maxStops: MAX_STOPS,
        })
      : null;
  const before = days[days.findIndex((d) => d.id === dayId) - 1];
  const home = isToday
    ? wayHome(
        before && dayFlight(before, days) !== 'LEAVES'
          ? stayOf(before.nextStay ?? before.stay)
          : null,
        nowTime,
        states,
        trip.destination,
      )
    : null;
  const wayThrough = route && !(home && route.toStay && route.stops === 0) && (
    <DayRouteLinks route={route} out={routeOut} today={isToday} />
  );
  const openBooking = (bookingId: string) =>
    router.push({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId },
    });
  /** Who's in, for a plan's row; nobody is asked on a trip of one, or about where the group sleeps. */
  const joiningOf = (p: Plan) =>
    asksWho(p, trip.members.length)
      ? {
          people: p.joining,
          names: nameList(p.joining, viewerId, it.joining.you),
          unanswered: p.viewerJoining === null,
        }
      : undefined;
  /** From one sheet to the next, still on the way back to where the first was opened from. */
  const goOn = (next: Exclude<Open, { kind: 'add' } | null>) =>
    setOpen((now) => ({
      ...next,
      from: now && 'from' in now ? now.from : undefined,
    }));
  const openPlan = (id: string) => goOn({ kind: 'plan', id });
  /** They closed the AI's ideas while it looked for them, and may be anywhere by now. */
  const ideasReady = ({ id, title }: Pick<Plan, 'id' | 'title'>, n: number, kept: string) => {
    const { keyOf, typing } = latest.current;
    // moved or removed meanwhile: the ideas were for another time
    if (keyOf(id) !== kept) return;
    const some = !!keptIdeas.get(kept)?.ideas.length;
    toast(n ? it.backups.ready(n, title) : it.backups.notReady(title, some), {
      // it would close the form that's open, with what's typed in it
      action: typing
        ? undefined
        : {
            label: n ? it.backups.seeIdeas(n) : it.backups.seeWhy,
            onPress: () =>
              !latest.current.typing &&
              router.dismissTo({
                pathname: '/trips/[id]/itinerary',
                params: { id: trip.id, suggest: id },
              }),
          },
    });
  };
  const backToBackups = (id: string) => goOn({ kind: 'plan', id, atBackups: true });
  /** On what's done instead of a booked plan: the booking is off the day, and one press away. */
  const stillBookedOf = ({ replacedBooking: b }: Plan) =>
    b
      ? {
          label: [it.backups.stillBooked(b.title), b.confirmationCode].filter(Boolean).join(' · '),
          onPress: () => {
            setOpen(null);
            openBooking(b.id);
          },
        }
      : undefined;
  /** A plan's row with its backups beside it, until it's over. */
  const besideOf = (plan: Plan | undefined, done: boolean) =>
    plan && plan.backups.length > 0 && takesBackups(plan) && !done
      ? (row: ReactNode) => (
          <BackupSwipe
            key={plan.id}
            title={plan.title}
            backups={plan.backups}
            onOpen={openPlan}
            onSwitch={canEdit ? (b) => void switchTo(plan, b) : undefined}
            switching={switching}
            booked={!!plan.booking}
          >
            {row}
          </BackupSwipe>
        )
      : undefined;
  /** A plan's price stays on its row, as it is on a backup's: "Belém · €12.00 pp". */
  const priced = (a: (typeof agenda)[number], plan: Plan) => {
    const { place, code } = splitCode(a.subtitle, a.booking?.confirmationCode);
    const words = placeAndCost({ location: place, costPerPerson: plan.costPerPerson });
    return { ...a, subtitle: [words, code].filter(Boolean).join(' · ') };
  };
  const agendaRow = (a: (typeof agenda)[number], i: number, first: boolean) => {
    // A booked plan reads as its booking's row, and still opens like any plan.
    const plan = a.activity ? plansById.get(a.activity.id) : undefined;
    const soon = !!liveState(states[i]);
    const way =
      !soon || (plan && outIds.has(plan.id))
        ? null
        : plan
          ? activityDirections(plan, trip.destination, dayDate)
          : a.booking && a.kind !== 'DROP_OFF'
            ? (directions(a.booking, legAt(a.booking.segments, dayDate ?? '', a.time))?.url ?? null)
            : null;
    return (
      <AgendaRow
        key={`${a.kind}-${a.booking?.id ?? a.activity?.id ?? i}`}
        item={plan ? priced(a, plan) : a}
        state={states[i]}
        first={first}
        leads
        end={endsAt(a, dayDate ?? '')}
        beside={besideOf(plan, states[i] === 'done')}
        mainRef={plan && focusArrived(plan.id)}
        note={plan?.description}
        joining={plan && joiningOf(plan)}
        out={!!plan && outIds.has(plan.id)}
        issues={
          plan && [
            ...problems.filter((p) => p.activityId === plan.id),
            ...adviceNotes(advice, plan.id),
          ]
        }
        onOpen={
          plan
            ? () => setOpen({ kind: 'plan', id: plan.id })
            : a.booking
              ? () => openBooking(a.booking!.id)
              : undefined
        }
        stillBooked={plan && stillBookedOf(plan)}
        onOpenPlace={plan ? undefined : openPlace(a.booking?.place, a.title)}
        onDirections={way ? () => void Linking.openURL(way) : undefined}
      />
    );
  };
  /** What My plans left out, and the way to see it. */
  const hiddenLine = (count: number) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => chooseMine(false)}
      style={({ pressed }) => [styles.hiddenLine, pressed && { opacity: 0.7 }]}
    >
      <Text variant="meta" color={colors.inkSecondary} style={{ flex: 1 }}>
        {it.joining.hidden(count)}
      </Text>
      <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
        {it.joining.show}
      </Text>
    </Pressable>
  );
  // Today leads with what's on now and next: what's already over folds into one row under it.
  const rows = agenda.map((a, i) => ({ a, i }));
  const over = isToday ? rows.filter(({ i }) => states[i] === 'done') : [];
  const ahead = isToday ? rows.filter(({ i }) => states[i] !== 'done') : rows;
  const lead = isToday ? routeAfter(ahead.map(({ i }) => states[i]!)) + 1 : ahead.length;

  /** The plan already on then, whose backup a new one could be; what's over is no use. */
  const planOnAt = (id: string, time: NewPlanTime) => {
    const on = days.find((d) => d.id === id);
    const date = on?.date.slice(0, 10);
    if (!on || !date || date < today) return undefined;
    const over = (p: Plan) =>
      id === dayId ? doneIds.has(p.id) : date === today && isOver(p, nowTime);
    const plan = planAt(
      on.activities.filter((p) => !over(p)),
      time,
      date,
    );
    return (
      plan && {
        id: plan.id,
        title: plan.title,
        time: whenText(plan) ?? hourOf(plan) ?? it.anyTime,
        slot: slotOf(plan),
        full: plan.backups.length >= MAX_BACKUPS,
        when: `${dayTitle(on, today)} · ${whenText(plan) ?? hourOf(plan) ?? it.anyTime}`,
      }
    );
  };

  // A backup opens like a plan, on its plan's day and at its time.
  const backup = open && open.kind !== 'add' ? backupById.get(open.id) : undefined;
  const openedPlan =
    backup?.plan ?? (open && open.kind !== 'add' ? plansById.get(open.id) : undefined);
  const opened = backup?.activity ?? openedPlan;
  const openedDay = openedPlan && dayOf(openedPlan.id);
  useEffect(() => {
    latest.current = {
      keyOf: (id) => {
        const plan = plansById.get(id);
        return plan && ideasKey(plan, dayOf(id)?.id);
      },
      typing: !!open && ['edit', 'add', 'backup'].includes(open.kind),
    };
  });
  const openedAt = openedPlan ? fullAgenda.findIndex((a) => a.activity?.id === openedPlan.id) : -1;
  const openedPast = !!openedDay && openedDay.date.slice(0, 10) < today;
  const openedDone = openedPast || fullStates[openedAt] === 'done';
  const openedTitle = openedDay ? dayTitle(openedDay, today) : it.unplanned;
  const planOfBackup = openedPlan && {
    id: openedPlan.id,
    title: openedPlan.title,
    when: `${openedTitle} · ${whenText(openedPlan) ?? it.anyTime}`,
  };
  const openedPlace = opened?.place ?? opened?.booking?.place;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.content, large && styles.contentLarge]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.headRow}>
          <Text variant="headline" accessibilityRole="header" style={styles.heading}>
            {it.title}
          </Text>
          {canEdit && day && <AddPlanButton onPress={() => setOpen({ kind: 'add' })} />}
        </View>

        {loading && !data ? (
          <>
            <Skeleton style={{ height: forecast.reaches ? 90 : 68, borderRadius: radius.card }} />
            <Skeleton style={{ height: 240, borderRadius: radius.card }} />
          </>
        ) : !data?.trip ? (
          <ErrorBlock message={it.loadFailed} onRetry={() => refetch()} />
        ) : (
          <>
            <NearMissNotice />
            <View style={styles.viewRow}>
              <View>
                <Segmented
                  label={t.showAs}
                  value={view}
                  onChange={setView}
                  options={[
                    { value: 'day', label: t.day },
                    { value: 'map', label: it.map },
                  ]}
                />
              </View>
              {isGroup && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: mineShown }}
                  onPress={() => chooseMine(!mineShown)}
                  style={[styles.minePill, mineShown && styles.mineOn]}
                >
                  {mineShown && <CheckIcon size={16} color={colors.surface} />}
                  <Text
                    variant="ui"
                    color={mineShown ? colors.surface : colors.ink}
                    style={{ fontFamily: font.bold }}
                  >
                    {it.joining.mine}
                  </Text>
                </Pressable>
              )}
            </View>
            <TripRibbon
              days={ribbon}
              selected={dayId}
              today={today}
              onPick={setPicked}
              forecast={forecast}
            />
            {view === 'map' ? (
              agendaQuery.loading && !agendaQuery.data ? (
                <Skeleton style={{ height: 320, borderRadius: radius.card }} />
              ) : agendaQuery.error && !agendaQuery.data ? (
                <ErrorBlock message={t.placesFailed} onRetry={() => agendaQuery.refetch()} />
              ) : (
                <TripMap
                  key={dayId}
                  {...onMap}
                  onOpenPlace={(s) => openPlace(s.place, s.title)?.()}
                />
              )
            ) : (
              <>
                <View style={styles.panel}>
                  <View style={[styles.panelHead, large && isToday && styles.panelHeadLeads]}>
                    <View style={styles.dayTitle}>
                      <Text variant="title" accessibilityRole="header">
                        {dayLabel}
                      </Text>
                      {/* today its row comes after the plans */}
                      {isToday && !!day?.activities.length && (
                        <Pressable
                          testID="today-day-plan"
                          accessibilityRole="button"
                          accessibilityLabel={problem ? `${t.dayPlan}. ${problem}` : t.dayPlan}
                          onPress={() => openDayPlan()}
                          style={({ pressed }) => [styles.toDayPlan, pressed && { opacity: 0.7 }]}
                        >
                          {problem && <AlertIcon size={16} color={colors.attentionInk} />}
                          <Text
                            variant="ui"
                            color={problem ? colors.attentionInk : colors.accentStrong}
                            style={{ fontFamily: font.bold }}
                          >
                            {t.dayPlan}
                          </Text>
                          <ChevronRightIcon
                            size={16}
                            color={problem ? colors.attentionInk : colors.accentStrong}
                          />
                        </Pressable>
                      )}
                    </View>
                    {day && <DayForecastLine date={day.date} forecast={forecast} />}
                  </View>
                  {!isToday && dayCheck}
                  {!isToday && wayThrough}
                  {!isToday && <DayStrips tripId={trip.id} day={day} />}
                  {agendaQuery.loading && !agendaQuery.data ? (
                    <AgendaSkeleton />
                  ) : agendaQuery.error && !agendaQuery.data ? (
                    <View style={{ padding: space.m }}>
                      <ErrorBlock message={t.planFailed} onRetry={() => agendaQuery.refetch()} />
                    </View>
                  ) : fullAgenda.length === 0 ? (
                    <>
                      {home && <DayRouteLinks route={home} out={[]} today />}
                      {isToday && wayThrough}
                      <View style={{ padding: space.m }}>
                        <EmptyBlock
                          message={t.nothingForDay}
                          action={
                            canEdit
                              ? { label: t.addAPlan, onPress: () => setOpen({ kind: 'add' }) }
                              : undefined
                          }
                        />
                      </View>
                    </>
                  ) : (
                    <>
                      {home && <DayRouteLinks route={home} out={[]} today />}
                      {ahead.slice(0, lead).map(({ a, i }, n) => agendaRow(a, i, n === 0))}
                      {isToday && wayThrough && (
                        <View style={lead > 0 && styles.afterRow}>{wayThrough}</View>
                      )}
                      {ahead.slice(lead).map(({ a, i }, n) => agendaRow(a, i, lead + n === 0))}
                      {isToday && hidden.size > 0 && ahead.length === 0 && (
                        <Text variant="ui" color={colors.inkSecondary} style={styles.nothingElse}>
                          {it.joining.nothingElse}
                        </Text>
                      )}
                      {over.length > 0 && (
                        <View style={(ahead.length > 0 || hidden.size > 0) && styles.hairline}>
                          <DoneFold
                            count={over.length}
                            open={showDone}
                            onToggle={() => setShowDone((v) => !v)}
                          />
                          {showDone && over.map(({ a, i }) => agendaRow(a, i, false))}
                        </View>
                      )}
                      {hiddenCount > 0 && (
                        <View style={agenda.length > 0 && styles.hairline}>
                          {hiddenLine(hiddenCount)}
                        </View>
                      )}
                    </>
                  )}
                  {isToday && (
                    <View style={styles.stripsBelow}>
                      {dayCheck}
                      <DayStrips tripId={trip.id} day={day} />
                    </View>
                  )}
                </View>

                {unplanned.length > 0 && (
                  <View style={styles.panel}>
                    <View style={styles.panelHead}>
                      <Text variant="title" accessibilityRole="header">
                        {t.unplannedCount(unplannedShown.length)}
                      </Text>
                      <Text variant="meta" color={colors.inkMuted}>
                        {t.unplannedBody}
                      </Text>
                    </View>
                    {unplannedShown.map((p, i) => (
                      <AgendaRow
                        key={p.id}
                        item={{
                          time: p.startTime,
                          title: p.title,
                          subtitle: placeAndCost(p),
                          activity: p,
                        }}
                        first={i === 0}
                        note={p.description}
                        beside={besideOf(p, false)}
                        joining={joiningOf(p)}
                        out={outIds.has(p.id)}
                        onOpen={() => setOpen({ kind: 'plan', id: p.id })}
                      />
                    ))}
                    {unplannedShown.length < unplanned.length &&
                      hiddenLine(unplanned.length - unplannedShown.length)}
                  </View>
                )}
              </>
            )}
            <OutsideTripBookings />
          </>
        )}
      </ScrollView>

      {open?.kind === 'plan' && opened && openedPlan && (
        <PlanSheet
          key={`${opened.id}-${links}`}
          plan={opened}
          startAtChildren={open.atBackups}
          startAtMove={open.atMove}
          backupsWay={
            backup || !takesBackups(opened)
              ? undefined
              : opened.backups[0]
                ? {
                    label: it.dayPlan.seeBackups(opened.backups[0].title, opened.backups.length),
                    some: true,
                  }
                : canEdit && !openedDone
                  ? {
                      label: it.backups.add,
                      onPress: () => goOn({ kind: 'backup', id: opened.id }),
                    }
                  : undefined
          }
          onSuggest={
            canEdit &&
            !openedDone &&
            !backup &&
            opened.backups.length < MAX_BACKUPS &&
            data?.trip?.assistantEnabled
              ? () => goOn({ kind: 'suggest', id: openedPlan.id })
              : undefined
          }
          backupOf={backup?.plan}
          onInstead={
            backup && canEdit && !openedDone
              ? () => void switchTo(backup.plan, backup.activity)
              : undefined
          }
          switching={!!opened && switching === opened.id}
          days={days}
          today={today}
          dayId={openedDay?.id ?? UNPLANNED}
          dayTitle={openedTitle}
          canEdit={canEdit}
          movable={canEdit && !backup && !opened.booking && !openedDone}
          over={openedPast}
          removing={removing}
          failed={removeFailed}
          issues={[
            ...issues.filter((i) => i.activityId === opened.id),
            // a backup is done at its plan's time
            ...(backup ? backupNotes(openedAdvice(openedPlan.id), 1) : openedAdvice(openedPlan.id)),
          ]}
          forecast={forecast}
          onEdit={() => goOn({ kind: 'edit', id: opened.id })}
          onChangeTime={
            canEdit && !backup && !opened.booking && noRoomFor(opened)
              ? () => goOn({ kind: 'edit', id: opened.id, time: true })
              : undefined
          }
          onMove={(target) => {
            setOpen(null);
            void moveTo(opened, target);
          }}
          onRemove={() =>
            void removePlan(opened.id, opened.title, opened.backups.length).then(
              (gone) => gone && setOpen(null),
            )
          }
          onOpenPlace={
            openedPlace
              ? () => {
                  setOpen(null);
                  openPlace(openedPlace, opened.title)?.();
                }
              : undefined
          }
          onOpenBooking={
            opened.booking
              ? () => {
                  setOpen(null);
                  openBooking(opened.booking!.id);
                }
              : undefined
          }
          stillBooked={!backup && openedPlan ? stillBookedOf(openedPlan) : undefined}
          onClose={() => {
            setOpen(null);
            clearFailed();
            if (open.from === 'overview') return router.navigate(`/trips/${trip.id}/overview`);
            if (open.from === 'plan' && openedDay) return openDayPlan(openedDay.id);
            if (hidden.has(opened.id))
              closeLeftOut.current = toast(it.joining.leftOut(opened.title), {
                action: { label: it.joining.show, onPress: () => chooseMine(false) },
              });
          }}
        >
          {!backup && takesBackups(opened) && (
            <BackupsSection
              backups={openedPlan.backups}
              onOpen={openPlan}
              onSwitch={canEdit && !openedDone ? (b) => void switchTo(openedPlan, b) : undefined}
              switching={switching}
              bookedTitle={openedPlan.booking ? openedPlan.title : undefined}
              notes={openedAdvice(openedPlan.id)}
              onAdd={
                canEdit && !openedDone
                  ? () => goOn({ kind: 'backup', id: openedPlan.id })
                  : undefined
              }
              onPick={() => goOn({ kind: 'ideas', id: openedPlan.id })}
              onSuggest={
                data?.trip?.assistantEnabled
                  ? () => goOn({ kind: 'suggest', id: openedPlan.id })
                  : undefined
              }
            />
          )}
        </PlanSheet>
      )}
      {open?.kind === 'backup' && openedPlan && (
        <PlanForm
          backupOf={planOfBackup}
          days={days}
          today={today}
          dayId={openedDay?.id ?? UNPLANNED}
          nearFor={near}
          onClose={() => backToBackups(openedPlan.id)}
          onSaved={({ id, title }) => {
            backToBackups(openedPlan.id);
            toast(it.backups.added(title), takeBack(id));
          }}
        />
      )}
      {open?.kind === 'ideas' && openedPlan && (
        <PickBackupSheet
          planId={openedPlan.id}
          onAdd={() => goOn({ kind: 'backup', id: openedPlan.id })}
          onClose={() => backToBackups(openedPlan.id)}
          onPicked={(idea) => {
            backToBackups(openedPlan.id);
            toast(
              it.backups.added(idea.title),
              undo(() => {
                setBackupFor({ variables: { activityId: idea.id, planId: null } }).catch((err) =>
                  toast(messageFromError(err, it.sheet.removeFailed), 'error'),
                );
              }),
            );
          }}
        />
      )}
      {open?.kind === 'suggest' && openedPlan && !!data?.trip?.assistantEnabled && (
        <SuggestBackupsSheet
          // moved to another time, what was suggested no longer fits: it asks again; and Undo puts ideas back
          key={`${ideasKey(openedPlan, openedDay?.id)}-${putBacks}`}
          day={openedDay?.id}
          plan={openedPlan}
          weather={dayDate ? weatherFor(openedPlan.id, dayDate, plan?.stops ?? [], forecast) : null}
          onClose={() => {
            if (!open.direct) return backToBackups(openedPlan.id);
            setOpen(null);
            if (open.from === 'plan' && openedDay) openDayPlan(openedDay.id);
          }}
          onAnswered={(n, kept) => ideasReady(openedPlan, n, kept)}
          onWrite={() => goOn({ kind: 'backup', id: openedPlan.id })}
          onAdded={(added, putBack) => {
            // where they came from, which names the new backup under the same warning
            if (open.direct && open.from === 'plan' && openedDay) {
              setOpen(null);
              openDayPlan(openedDay.id);
            } else backToBackups(openedPlan.id);
            const only = added.length === 1 && added[0];
            toast(
              only
                ? it.backups.added(only.title)
                : it.backups.addedMany(added.length, openedPlan.title),
              takeBack(
                added.map((b) => b.id),
                () => {
                  putBack();
                  setPutBacks((n) => n + 1);
                  toast(it.backups.takenBack(added.length));
                },
              ),
            );
          }}
        />
      )}
      {open?.kind === 'edit' && opened && (
        <PlanForm
          plan={opened}
          backupOf={backup && planOfBackup}
          days={days}
          today={today}
          dayId={openedDay?.id ?? UNPLANNED}
          nearFor={near}
          noRoom={noRoomFor(opened)}
          changeTime={open.time}
          onClose={() => goOn({ kind: 'plan', id: opened.id })}
          onSaved={(saved) => {
            setOpen(null);
            if (!backup && !opened.booking && !openedDone && foldsAway(saved))
              toast(it.form.savedOver, showPlan(saved.id));
            else toast(it.form.saved);
          }}
        />
      )}
      {open?.kind === 'add' && day && (
        <PlanForm
          days={days}
          today={today}
          dayId={day.id}
          planAt={planOnAt}
          nearFor={near}
          onClose={() => setOpen(null)}
          onSaved={(saved) => {
            setOpen(null);
            const { id } = saved;
            const on = days.find((d) => d.id === saved.dayId);
            if (saved.asBackup) {
              toast(it.backups.added(saved.title), takeBack(id));
              return;
            }
            if (on && foldsAway(saved)) {
              toast(it.form.addedOver(dayTitle(on, today)), showPlan(id));
              return;
            }
            toast(it.form.added(on ? dayTitle(on, today) : it.unplanned), takeBack(id));
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // tight at the top: Now and Next must fit a small phone's first screen
  content: { padding: space.m, paddingBottom: TOAST_BOTTOM, gap: space.m - 4 },
  headRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.m,
    rowGap: space.s,
  },
  // never squeezed: when the button doesn't fit beside it, the row wraps (§1.6)
  heading: { flexGrow: 1, flexShrink: 0 },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 4,
  },
  panelHead: { paddingHorizontal: space.m, paddingVertical: space.m - 4, gap: 2 },
  hairline: { borderTopWidth: 1, borderTopColor: colors.border },
  dayTitle: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.s,
  },
  // 44px to touch, without making the heading taller
  toDayPlan: {
    minHeight: TOUCH,
    marginVertical: -12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  // the pill drops under Day · Map when large text leaves no room beside it (§1.6)
  viewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
  },
  minePill: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.m - 4,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  mineOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  nothingElse: { paddingHorizontal: space.m, paddingBottom: space.m },
  // Next's title stays on a small phone's first screen at the largest text
  contentLarge: { gap: space.s },
  panelHeadLeads: { paddingBottom: 0 },
  hiddenLine: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
  afterRow: { marginTop: space.s },
  stripsBelow: { paddingTop: space.s },
});
