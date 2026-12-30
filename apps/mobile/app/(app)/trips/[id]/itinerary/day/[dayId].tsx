import { useApolloClient, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../../src/components/Button';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SlidersIcon,
} from '../../../../../../src/components/Icons';
import { ArrangementSheet } from '../../../../../../src/components/itinerary/ArrangementSheet';
import {
  MobileArrangementDocument,
  MobileDayPlanDocument,
  type DayPlan,
} from '../../../../../../src/components/itinerary/dayPlan';
import { DayStops, type FixedBooking } from '../../../../../../src/components/itinerary/DayStops';
import { IssueNotes } from '../../../../../../src/components/itinerary/IssueNotes';
import { UNPLANNED } from '../../../../../../src/components/itinerary/planDays';
import { PlanForm } from '../../../../../../src/components/itinerary/PlanForm';
import { PlanningSheet } from '../../../../../../src/components/itinerary/PlanningSheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../../src/components/States';
import { Text } from '../../../../../../src/components/Text';
import { useToast } from '../../../../../../src/components/Toast';
import { dayStates } from '../../../../../../src/lib/dayStates';
import { messageFromError } from '../../../../../../src/lib/errors';
import { formatDay, nowHHMM, todayIn } from '../../../../../../src/lib/format';
import { useMessages } from '../../../../../../src/lib/language';
import { nearFor } from '../../../../../../src/lib/nearFor';
import {
  canArrange,
  getAroundLabel,
  legAt,
  localTime,
  paceLabel,
} from '../../../../../../src/lib/shared';
import { useTrip } from '../../../../../../src/lib/trip';
import { useNow } from '../../../../../../src/lib/useNow';
import { colors, font, radius, space, TOUCH } from '../../../../../../src/theme/tokens';
import { ItineraryAgendaDocument, ItineraryDaysDocument } from '../index';

/** What Arrange this day answered: a better order to look at, or why there is none. */
type Suggestion = { better: boolean; reason: string; plan: DayPlan };
const NOBODY: ReadonlySet<string> = new Set();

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
  const it = useMessages().itinerary;
  const t = it.dayPlan;
  const toast = useToast();
  const client = useApolloClient();
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const now = nowHHMM(trip.timeZone, new Date(nowMs));

  const variables = { id: trip.id, dayId };
  const daysQuery = useQuery(ItineraryDaysDocument, { variables: { id: trip.id } });
  const agendaQuery = useQuery(ItineraryAgendaDocument, { variables });
  const planQuery = useQuery(MobileDayPlanDocument, { variables });
  const queries = [daysQuery, agendaQuery, planQuery];
  const refetchAll = () => Promise.all(queries.map((q) => q.refetch()));
  const [refreshing, setRefreshing] = useState(false);

  const [settings, setSettings] = useState(planning === '1');
  const [editing, setEditing] = useState<{ id: string; time: boolean } | null>(null);
  const [working, setWorking] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const days = daysQuery.data?.trip?.days ?? [];
  const day = days.find((d) => d.id === dayId);
  const date = day?.date.slice(0, 10);
  const settled = planQuery.data?.trip;
  const plan = settled?.day?.plan;
  const agenda = agendaQuery.data?.trip?.agenda ?? [];
  const dayName = day ? it.app.dayLabel(day.position + 1, formatDay(day.date)) : '';
  const isPast = !!date && date < today;

  const suggest = async () => {
    setWorking(true);
    setFailed(null);
    setSuggestion(null);
    try {
      const { data } = await client.query({
        query: MobileArrangementDocument,
        variables,
        fetchPolicy: 'network-only',
      });
      const found = data?.trip?.day?.arrangement;
      if (found) setSuggestion(found);
      else setFailed(t.betterFailed);
    } catch (err) {
      setFailed(messageFromError(err, t.betterFailed));
    } finally {
      setWorking(false);
    }
  };
  const arrangeable = canEdit && !isPast && !!plan && canArrange(plan.stops);
  const asked = useRef(false);
  useEffect(() => {
    if (arrange !== '1' || !arrangeable || asked.current) return;
    asked.current = true;
    void suggest();
  });

  const content = (p: DayPlan, how: NonNullable<typeof settled>): ReactNode => {
    const states = dayStates(agenda, date, today, now, NOBODY);
    const done = new Set(agenda.flatMap((a, i) => (states[i] === 'done' ? [a.activity?.id] : [])));
    // a warning only asks for what's still ahead
    const issues = isPast ? [] : p.issues.filter((i) => !i.activityId || !done.has(i.activityId));
    const dayIssues = issues.filter((i) => !i.activityId);
    const bookings: FixedBooking[] = agenda.flatMap((a, i) => {
      const { booking, kind } = a;
      if (!booking || a.activity) return [];
      if (kind !== 'BOOKING' && kind !== 'PICK_UP' && kind !== 'DROP_OFF') return [];
      const leg = legAt(booking.segments, date ?? '', a.time);
      return [
        {
          key: `${booking.id}-${kind}-${i}`,
          type: booking.type,
          title: a.title,
          start: a.time ?? null,
          // a car's return is a moment, not a range
          end: kind === 'BOOKING' ? localTime(leg?.arriveLocal ?? booking.endLocal) : null,
        },
      ];
    });
    const full = `${it.plan.pace(paceLabel(how.pace))} · ${getAroundLabel(how.getAround)}`;
    const free = `${p.freeFrom ? t.freeFrom(p.freeFrom) : ''}${p.freeUntil ? t.until(p.freeUntil) : ''}`;
    const hasTravel = p.stops.some((s) => s.travel) || !!p.backToStay;
    const hasTypical = p.stops.some((s) => s.durationEstimated && s.activity.place);
    const blocks = (id: string) => issues.some((i) => i.blocking && i.activityId === id);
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

        {p.stops.length + bookings.length === 0 ? (
          <EmptyBlock message={it.app.nothingForDay} />
        ) : (
          <DayStops
            plan={p}
            issues={issues}
            bookings={bookings}
            stayPlace={day?.stay?.booking.place ?? null}
            home={(day?.nextStay ?? day?.stay)?.booking ?? null}
            moves={!!day?.nextStay}
            // a time that has passed is no advice
            isAhead={(s) =>
              !isPast && !done.has(s.activity.id) && (date !== today || s.start >= now)
            }
            onEdit={
              canEdit
                ? (s) =>
                    setEditing({
                      id: s.activity.id,
                      time: !!s.activity.partOfDay && blocks(s.activity.id),
                    })
                : undefined
            }
          />
        )}

        {arrangeable && (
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

  const edited = editing && day?.activities.find((a) => a.id === editing.id);
  const ready = queries.every((q) => q.data);
  const lost = queries.some((q) => q.error && !q.data);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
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
        <View accessible accessibilityRole="header" style={{ gap: space.xs }}>
          <Text variant="headline">{it.app.dayPlan}</Text>
          {day && (
            <Text variant="title" color={colors.inkSecondary}>
              {dayName}
            </Text>
          )}
        </View>
        {lost ? (
          <ErrorBlock message={it.app.planFailed} onRetry={refetchAll} />
        ) : !ready ? (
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
      {suggestion?.better && (
        <ArrangementSheet
          dayId={dayId}
          reason={suggestion.reason}
          plan={suggestion.plan}
          onClose={() => setSuggestion(null)}
          onArranged={() => {
            setSuggestion(null);
            toast(t.arranged(dayName));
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
          noRoom={editing.time}
          changeTime={editing.time}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            // what was said about the order was about the day before this change
            setSuggestion(null);
            toast(it.form.saved);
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
