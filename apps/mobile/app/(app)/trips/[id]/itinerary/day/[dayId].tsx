import { useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../../src/components/Button';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SlidersIcon,
} from '../../../../../../src/components/Icons';
import { ArrangementSheet } from '../../../../../../src/components/itinerary/ArrangementSheet';
import {
  MobileDayPlanDocument,
  UndoArrangeMobileDayDocument,
  type DayPlan,
} from '../../../../../../src/components/itinerary/dayPlan';
import {
  DayForecastLine,
  useTripForecast,
} from '../../../../../../src/components/itinerary/DayForecast';
import { DayStops, type FixedBooking } from '../../../../../../src/components/itinerary/DayStops';
import { IssueNotes } from '../../../../../../src/components/itinerary/IssueNotes';
import { dayTitle, UNPLANNED } from '../../../../../../src/components/itinerary/planDays';
import { AddPlanButton } from '../../../../../../src/components/itinerary/AddPlanButton';
import { PlanForm } from '../../../../../../src/components/itinerary/PlanForm';
import { PlanSheet } from '../../../../../../src/components/itinerary/PlanSheet';
import { usePlanActions } from '../../../../../../src/components/itinerary/usePlanActions';
import { PlanningSheet } from '../../../../../../src/components/itinerary/PlanningSheet';
import { useArrangement } from '../../../../../../src/components/itinerary/useArrangement';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../../src/components/States';
import { Text } from '../../../../../../src/components/Text';
import { useToast } from '../../../../../../src/components/Toast';
import { alreadyOver } from '../../../../../../src/lib/alreadyOver';
import { dayStates } from '../../../../../../src/lib/dayStates';
import { failureFrom } from '../../../../../../src/lib/errors';
import { formatDay, nowHHMM, todayIn } from '../../../../../../src/lib/format';
import { useMessages } from '../../../../../../src/lib/language';
import { nearFor } from '../../../../../../src/lib/nearFor';
import {
  adviceNotes,
  daySoon,
  MAX_BACKUPS,
  orderAdvice,
  takesBackups,
  asksWho,
  besidesTravel,
  canArrange,
  drivesRental,
  getAroundLabel,
  fixedBooking,
  paceLabel,
  planClaims,
  shownBookings,
  undoOrder,
  weatherAdvice,
  whyNoArrange,
} from '../../../../../../src/lib/shared';
import { useTrip } from '../../../../../../src/lib/trip';
import { useNow } from '../../../../../../src/lib/useNow';
import { colors, font, radius, space, TOUCH } from '../../../../../../src/theme/tokens';
import { ItineraryAgendaDocument, ItineraryDaysDocument } from '../index';

/**
 * Day plan on the phone (rules M1–M4 · App day plan): the day in time with the travel between its
 * stops, what doesn't work and why, how the trip's days are planned, and Arrange this day.
 */
export default function DayPlanScreen() {
  const { dayId, arrange, planning } = useLocalSearchParams<{
    dayId: string;
    /** Opens with the suggested order. */
    arrange?: string;
    /** Opens with Day planning (pace and getting around). */
    planning?: string;
  }>();
  const { trip, canEdit } = useTrip();
  const msgs = useMessages();
  const it = msgs.itinerary;
  const t = it.dayPlan;
  const toast = useToast();
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const now = nowHHMM(trip.timeZone, new Date(nowMs));

  const variables = { id: trip.id, dayId };
  const daysQuery = useQuery(ItineraryDaysDocument, { variables: { id: trip.id } });
  const agendaQuery = useQuery(ItineraryAgendaDocument, { variables });
  const planQuery = useQuery(MobileDayPlanDocument, { variables });
  const queries = [daysQuery, agendaQuery, planQuery];
  const { forecast, refetch: refetchForecast } = useTripForecast(trip, { today, time: now });
  const refetchAll = () => Promise.all([...queries.map((q) => q.refetch()), refetchForecast()]);
  const [refreshing, setRefreshing] = useState(false);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [settings, setSettings] = useState(planning === '1');
  const [adding, setAdding] = useState(false);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [atMove, setAtMove] = useState(false);
  /** `time`: opened to change the time. */
  const [editing, startEditing] = useState<{ id: string; time: boolean } | null>(null);
  const setEditing = (next: typeof editing) => {
    // back from the form the plan's sheet is as usual
    setAtMove(false);
    startEditing(next);
  };

  const days = daysQuery.data?.trip?.days ?? [];
  const day = days.find((d) => d.id === dayId);
  const date = day?.date.slice(0, 10);
  const settled = planQuery.data?.trip;
  const plan = settled?.day?.plan;
  const agenda = agendaQuery.data?.trip?.agenda ?? [];
  const dayName = day ? it.app.dayLabel(day.position + 1, formatDay(day.date)) : '';
  // Next is what's next for the viewer, as on Itinerary.
  const outIds = new Set(
    (day?.activities ?? [])
      .filter((a) => asksWho(a, trip.members.length) && a.viewerJoining === false)
      .map((a) => a.id),
  );
  const states = dayStates(agenda, date, today, now, outIds);
  const doneIds = new Set(agenda.flatMap((a, i) => (states[i] === 'done' ? [a.activity?.id] : [])));
  const done = (id: string) => doneIds.has(id);
  /** Today, where each one stands; what's on without the viewer isn't their Now. */
  const stateOf: Parameters<typeof DayStops>[0]['stateOf'] = (item) => {
    if (date !== today) return undefined;
    const at = agenda.findIndex((a) =>
      'stop' in item
        ? a.activity?.id === item.stop.activity.id
        : !a.activity && a.booking?.id === item.booking.booking.id && a.time === item.booking.start,
    );
    const out = 'stop' in item && outIds.has(item.stop.activity.id);
    return out && states[at] !== 'done' ? undefined : states[at];
  };
  const actions = usePlanActions({
    days,
    unplanned: daysQuery.data?.trip?.unplannedActivities ?? [],
    today,
  });
  const openBooking = (bookingId: string) =>
    router.push({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId },
    });
  /** They are on Itinerary, in the plan's sheet there. */
  const openBackups = (planId: string) =>
    router.dismissTo({
      pathname: '/trips/[id]/itinerary',
      params: { id: trip.id, day: dayId, activity: planId, at: 'backups', from: 'plan' },
    });
  const isPast = !!date && date < today;
  const backupsWay = (
    { id, backups }: NonNullable<typeof day>['activities'][number],
    leave?: () => void,
  ) =>
    backups[0] || canEdit
      ? {
          label: backups[0] ? t.seeBackups(backups[0].title, backups.length) : it.backups.add,
          hasBackups: !!backups[0],
          onPress: () => {
            leave?.();
            openBackups(id);
          },
        }
      : undefined;

  /** The AI's ideas for backups, which are on Itinerary too. */
  const suggestFor = (plan: NonNullable<typeof day>['activities'][number], leave?: () => void) =>
    canEdit &&
    takesBackups(plan) &&
    plan.backups.length < MAX_BACKUPS &&
    daysQuery.data?.trip?.assistantEnabled
      ? () => {
          leave?.();
          router.dismissTo({
            pathname: '/trips/[id]/itinerary',
            params: { id: trip.id, day: dayId, suggest: plan.id, from: 'plan' },
          });
        }
      : undefined;

  const bookings: FixedBooking[] = day ? shownBookings(day).map(fixedBooking) : [];

  const [undoArrange] = useMutation(UndoArrangeMobileDayDocument, { refetchQueries: 'active' });
  /** Puts back the order and times from before Use this order. */
  const undo = async (stops: ReturnType<typeof undoOrder>) => {
    try {
      await undoArrange({ variables: { dayId, stops } });
      toast(t.restored(dayName));
    } catch (err) {
      toast(failureFrom(err, t.restoreFailed), {
        kind: 'error',
        action: { label: msgs.common.tryAgain, onPress: () => void undo(stops) },
      });
    }
  };

  const { working, suggestion, failed, suggest, clear } = useArrangement(variables, planQuery.data);
  const arrangeable = canEdit && !isPast && !!plan && canArrange(plan.stops);
  const noArrange = canEdit && !isPast && plan ? whyNoArrange(plan.stops) : null;
  const advice = plan && date ? weatherAdvice(date, plan.stops, forecast) : null;
  const asked = useRef(false);
  useEffect(() => {
    if (arrange !== '1' || !arrangeable || asked.current) return;
    asked.current = true;
    void suggest();
  });

  /** Its part of the day has a problem: another time is the way out. */
  const noRoom = (a: { id: string; partOfDay?: string | null }) =>
    !isPast &&
    !!a.partOfDay &&
    !done(a.id) &&
    !!plan?.issues.some((i) => i.blocking && i.activityId === a.id);

  const content = (p: DayPlan, how: NonNullable<typeof settled>): ReactNode => {
    // a warning only asks for what's still ahead
    const issues = isPast ? [] : p.issues.filter((i) => !i.activityId || !done(i.activityId));
    const dayIssues = issues.filter((i) => !i.activityId);
    const full = `${it.plan.pace(paceLabel(how.pace))} · ${getAroundLabel(how.getAround)}${drivesRental(p, how.getAround) ? t.withCar : ''}`;
    const free = `${p.freeFrom ? t.freeFrom(p.freeFrom) : ''}${p.freeUntil ? t.freeUntil(p.freeUntil) : ''}`;
    const { hasTravel, hasTypical } = planClaims(p);
    const arrangeDay = arrangeable && (
      <View style={{ gap: space.s }}>
        <Button
          testID="arrange-day"
          label={working ? t.working : t.arrange}
          busy={working}
          onPress={() => void suggest()}
        />
        <View accessibilityLiveRegion="polite">
          {failed ? (
            <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
              {failed}
            </Text>
          ) : suggestion && !suggestion.better ? (
            <Text variant="strong">{suggestion.reason}</Text>
          ) : (
            <Text variant="meta" color={colors.inkMuted}>
              {t.arrangeWhy}
            </Text>
          )}
        </View>
      </View>
    );
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${it.settings.button(full, canEdit)}${free}`}
          onPress={() => setSettings(true)}
          style={({ pressed }) => [styles.settings, pressed && { borderColor: colors.borderInput }]}
        >
          <SlidersIcon size={16} color={colors.accentStrong} />
          <Text variant="ui" color={colors.inkSecondary} style={{ flex: 1 }}>
            {full}
            {free}
          </Text>
          <ChevronRightIcon size={16} color={colors.inkMuted} />
        </Pressable>

        {dayIssues.length > 0 && (
          <View style={[styles.issues, dayIssues.some((i) => i.blocking) && styles.issuesBad]}>
            <IssueNotes issues={dayIssues} />
          </View>
        )}

        {arrangeDay}
        {noArrange && (
          <Text variant="meta" color={colors.inkMuted}>
            {noArrange}
          </Text>
        )}

        {p.stops.length + bookings.length === 0 ? (
          <EmptyBlock message={it.app.nothingForDay} />
        ) : (
          <DayStops
            plan={p}
            issues={[
              ...besidesTravel(issues),
              ...p.stops.flatMap((s) => adviceNotes(advice, s.activity.id)),
            ]}
            bookings={bookings}
            stayPlace={day?.stay?.booking.place ?? null}
            home={(day?.nextStay ?? day?.stay)?.booking ?? null}
            moves={!!day?.nextStay}
            // a time that has passed is no advice
            isAhead={(s) => !isPast && !done(s.activity.id) && (date !== today || s.start >= now)}
            stateOf={stateOf}
            onOpen={(s) => {
              // a form can outlive its plan, when somebody else takes it off
              setEditing(null);
              setOpenedId(s.activity.id);
            }}
            onOpenBooking={openBooking}
            onBackups={(s) => {
              const plan = day?.activities.find((a) => a.id === s.activity.id);
              if (!plan) return [];
              const onPress = suggestFor(plan);
              const ai = onPress && { label: it.backups.suggest, onPress };
              const way = backupsWay(plan);
              // one that's there comes first; else the AI before adding one
              return (way?.hasBackups ? [way, ai] : [ai, way]).filter((w) => !!w);
            }}
            onMove={
              canEdit
                ? (s) => {
                    setAtMove(true);
                    setOpenedId(s.activity.id);
                  }
                : undefined
            }
            onChangeTime={
              canEdit ? (s) => setEditing({ id: s.activity.id, time: true }) : undefined
            }
          />
        )}

        {(hasTravel || hasTypical) && (
          <Text variant="meta" color={colors.inkMuted}>
            {hasTravel && (p.travelEstimated ? t.travelEstimated : t.travelGoogle)}
            {hasTypical && t.typicalNote}
          </Text>
        )}
      </>
    );
  };

  const opened = day?.activities.find((a) => a.id === openedId);
  const openedPlace = opened?.place ?? opened?.booking?.place;
  const replaced = opened?.replacedBooking;
  const openedIssues = isPast ? [] : (plan?.issues ?? []).filter((i) => i.activityId === openedId);
  const closePlan = () => {
    setOpenedId(null);
    actions.clearFailed();
  };
  const edited = editing && day?.activities.find((a) => a.id === editing.id);
  const ready = queries.every((q) => q.data);
  // The other two fail on a day that was removed, so ask the trip's days first.
  const gone = !!daysQuery.data && !day;
  /** The day beside this one, in its place, so Back still leads to Itinerary. */
  const dayLink = (step: 1 | -1, label: string, Icon: typeof ChevronLeftIcon) => {
    const at = days.findIndex((d) => d.id === dayId);
    const to = at < 0 ? undefined : days[at + step];
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !to }}
        disabled={!to}
        onPress={() =>
          to &&
          router.replace({
            pathname: '/trips/[id]/itinerary/day/[dayId]',
            params: { id: trip.id, dayId: to.id },
          })
        }
        style={({ pressed }) => [styles.step, pressed && { opacity: 0.7 }]}
      >
        <Icon size={20} color={to ? colors.accentStrong : colors.borderInput} />
      </Pressable>
    );
  };
  const lost = queries.some((q) => q.error && !q.data);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void refetchAll()
                .catch(() => undefined)
                .finally(() => setRefreshing(false));
            }}
          />
        }
      >
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            router.canGoBack()
              ? router.back()
              : router.replace({ pathname: '/trips/[id]/itinerary', params: { id: trip.id } })
          }
          style={styles.back}
        >
          <ChevronLeftIcon size={16} color={colors.accentStrong} />
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {it.title}
          </Text>
        </Pressable>
        <View style={styles.header}>
          <View accessible accessibilityRole="header" style={styles.title}>
            <Text variant="headline">{it.app.dayPlan}</Text>
            {day && (
              <Text variant="title" color={colors.inkSecondary}>
                {dayName}
              </Text>
            )}
          </View>
          <View style={styles.steps}>
            {dayLink(-1, t.previousDay, ChevronLeftIcon)}
            {dayLink(1, t.nextDay, ChevronRightIcon)}
            {canEdit && day && !isPast && <AddPlanButton onPress={() => setAdding(true)} />}
          </View>
        </View>
        {day && <DayForecastLine date={day.date} forecast={forecast} named />}
        {gone ? (
          <EmptyBlock message={it.app.dayGone} />
        ) : lost ? (
          <ErrorBlock message={it.app.planFailed} onRetry={refetchAll} />
        ) : !ready || (date && daySoon(date, forecast)) ? (
          <>
            <Skeleton style={{ height: 48 }} />
            <Skeleton style={{ height: 88, borderRadius: radius.card }} />
            <Skeleton style={{ height: 88, borderRadius: radius.card }} />
          </>
        ) : !day || !plan || !settled ? (
          <EmptyBlock message={it.app.dayGone} />
        ) : (
          content(plan, settled)
        )}
      </ScrollView>

      {settings && settled && (
        <PlanningSheet
          tripId={trip.id}
          pace={settled.pace}
          getAround={settled.getAround}
          canEdit={canEdit}
          onClose={() => setSettings(false)}
        />
      )}
      {/* an answer that arrives over an open sheet waits for it to close */}
      {suggestion?.better && !opened && !edited && !adding && !settings && (
        <ArrangementSheet
          dayId={dayId}
          reason={suggestion.reason}
          plan={suggestion.plan}
          bookings={bookings}
          weather={orderAdvice(date, suggestion.plan.stops, plan?.stops ?? [], forecast)}
          group={trip.members.length > 1}
          onClose={clear}
          onArranged={(arranged) => {
            const was = undoOrder(day?.activities ?? [], arranged);
            clear();
            // the new order starts at the top, wherever Arrange this day was
            scroll.current?.scrollTo({ y: 0, animated: false });
            toast(t.arranged(dayName), {
              action: { label: it.sheet.undo, onPress: () => void undo(was) },
            });
          }}
        />
      )}
      {opened && day && !edited && (
        <PlanSheet
          plan={opened}
          startAtMove={atMove}
          backupsWay={takesBackups(opened) ? backupsWay(opened, closePlan) : undefined}
          onSuggest={suggestFor(opened, closePlan)}
          forecast={forecast}
          days={days}
          today={today}
          dayId={day.id}
          dayTitle={dayTitle(day, today)}
          canEdit={canEdit}
          movable={canEdit && !opened.booking && !isPast && !done(opened.id)}
          over={isPast}
          removing={actions.removing}
          failed={actions.removeFailed}
          issues={[...(done(opened.id) ? [] : openedIssues), ...adviceNotes(advice, opened.id)]}
          onEdit={() => setEditing({ id: opened.id, time: false })}
          onChangeTime={
            canEdit && !opened.booking && noRoom(opened)
              ? () => setEditing({ id: opened.id, time: true })
              : undefined
          }
          onMove={(target) => {
            closePlan();
            void actions.moveTo(opened, target);
          }}
          onRemove={() =>
            void actions
              .removePlan(opened.id, opened.title, opened.backups.length)
              .then((gone) => gone && closePlan())
          }
          onOpenPlace={
            openedPlace
              ? () => {
                  closePlan();
                  router.push({
                    pathname: '/trips/[id]/itinerary/place/[placeId]',
                    params: { id: trip.id, placeId: openedPlace.id, title: opened.title },
                  });
                }
              : undefined
          }
          onOpenBooking={
            opened.booking
              ? () => {
                  closePlan();
                  openBooking(opened.booking!.id);
                }
              : undefined
          }
          stillBooked={
            replaced
              ? {
                  label: [it.backups.stillBooked(replaced.title), replaced.confirmationCode]
                    .filter(Boolean)
                    .join(' · '),
                  onPress: () => {
                    closePlan();
                    openBooking(replaced.id);
                  },
                }
              : undefined
          }
          onClose={closePlan}
        />
      )}
      {adding && day && (
        <PlanForm
          days={days}
          today={today}
          dayId={day.id}
          nearFor={nearFor({ days, open: { dayId, agenda }, today, now })}
          onClose={() => setAdding(false)}
          onSaved={(saved) => {
            setAdding(false);
            const on = days.find((d) => d.id === saved.dayId);
            const title = on ? dayTitle(on, today) : it.unplanned;
            const over = alreadyOver(saved, days, today, now);
            toast(
              over ? it.form.addedOver(title) : it.form.added(title),
              actions.takeBack(saved.id),
            );
          }}
        />
      )}
      {edited && (
        <PlanForm
          plan={edited}
          days={days}
          today={today}
          dayId={day?.id ?? UNPLANNED}
          nearFor={nearFor({ days, open: { dayId, agenda }, today, now })}
          noRoom={noRoom(edited)}
          changeTime={editing.time}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            closePlan();
            const over =
              !done(edited.id) && !edited.booking && alreadyOver(saved, days, today, now);
            toast(over ? it.form.savedOver : it.form.saved);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.s, paddingBottom: space.xl, gap: space.m - 4 },
  back: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'flex-start',
  },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 140, gap: space.xs },
  steps: { flexDirection: 'row', alignItems: 'center' },
  step: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  settings: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  issues: {
    padding: space.m - 4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceColumn,
  },
  issuesBad: { borderColor: colors.attention, backgroundColor: colors.tintOrange },
});
