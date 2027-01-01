import { useApolloClient, useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { AgendaRow, AgendaSkeleton } from '../../../../src/components/AgendaRow';
import { BellIcon } from '../../../../src/components/Icons';
import { InsuranceRow } from '../../../../src/components/InsuranceRow';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../src/components/States';
import { Text } from '../../../../src/components/Text';
import { TripScene, WeatherIcon } from '../../../../src/components/TripScene';
import { OutsideTripBookings, useRefetchTripDates } from '../../../../src/components/TripDates';
import { graphql } from '../../../../src/gql';
import type { DayAgendaQuery, TripOverviewQuery } from '../../../../src/gql/graphql';
import { PrivateDocumentListDocument } from '../../../../src/lib/documentQueries';
import {
  formatMoney,
  inAppDirection,
  linePart,
  nowHHMM,
  todayIn,
  toNumber,
} from '../../../../src/lib/format';
import { useMessages } from '../../../../src/lib/language';
import { intlLocale } from '../../../../../web/src/lib/i18n/locale';
import type { Messages } from '../../../../../web/src/lib/i18n/messages';
import { budgetLine, myBudgetLine } from '../../../../src/lib/shared';
import {
  BOOKING_TYPES,
  activityDirections,
  agendaStates,
  endsAt,
  asksWho,
  countdown,
  dayShift,
  daysFrom,
  directions,
  duration,
  duringPart,
  inDays,
  BLOCK,
  lightAt,
  localDate,
  leaveBy,
  localDay,
  localTime,
  reminderWhen,
  SCENE_HEIGHT,
  sceneFor,
  splitReminders,
  TEXT,
  untilTime,
  WEATHER_EVERY_MS,
  weatherText,
  whenText,
  type PartOfDay,
  type AgendaState,
} from '../../../../src/lib/shared';
import { isLargeText, scaledWidth } from '../../../../src/lib/textScale';
import { useTrip } from '../../../../src/lib/trip';
import { useNow } from '../../../../src/lib/useNow';
import { colors, font, radius, space, TOUCH } from '../../../../src/theme/tokens';

export const TripOverviewDocument = graphql(`
  query TripOverview($id: ID!) {
    trip(id: $id) {
      id
      days {
        id
        date
        position
      }
      upNext {
        startsAt
        booking {
          id
          type
          title
          provider
          confirmationCode
          bookingUrl
          startLocal
          location
          address
        }
        segment {
          id
          number
          fromCode
          fromName
          toCode
          toName
          departsAt
          arrivesAt
          departLocal
          arriveLocal
        }
      }
      reminders(limit: 6) {
        key
        kind
        title
        fireAt
        targetAt
        booking {
          id
        }
      }
      expenseSummary {
        total
        viewerBalance
        viewerPaid
        expenseCount
        budget {
          remaining
          perDay
          leftToday
        }
      }
      mySpending {
        budget {
          remaining
          perDay
          leftToday
        }
      }
    }
  }
`);

/** Asked for on its own, so a slow forecast never holds up the screen. */
export const TripWeatherDocument = graphql(`
  query TripWeather($id: ID!) {
    trip(id: $id) {
      id
      weather {
        date
        temperature
        condition
        until
        next
        sunrise
        sunset
      }
    }
  }
`);

export const DayAgendaDocument = graphql(`
  query DayAgenda($id: ID!, $dayId: ID!) {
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
          confirmationCode
          endLocal
          segments {
            id
            departLocal
            arriveLocal
          }
        }
        activity {
          id
          viewerJoining
          durationMinutes
          backups {
            id
            title
          }
          partOfDay
          location
          place {
            id
            lat
            lng
          }
          booking {
            id
            type
            location
            address
            segments {
              id
              fromCode
              fromName
              departLocal
            }
            place {
              id
              lat
              lng
            }
          }
        }
      }
    }
  }
`);

type UpNext = NonNullable<NonNullable<TripOverviewQuery['trip']>['upNext']>;

const utcDay = (date: string) => new Date(`${date}T00:00:00Z`);
const weekdayName = (d: Date) =>
  new Intl.DateTimeFormat(intlLocale(), { weekday: 'long', timeZone: 'UTC' }).format(d);
const monthDay = (d: Date) =>
  new Intl.DateTimeFormat(intlLocale(), { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    d,
  );
/** Height of one line of the forecast at normal text size, its icon included. */
const WEATHER_LINE = 20;
const LEAVE_BEFORE_MS = 150 * 60_000;

function greeting(timeZone: string, nowMs: number, o: Messages['overview']) {
  let hour = new Date(nowMs).getHours();
  try {
    hour = Number(
      new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(
        new Date(nowMs),
      ),
    );
  } catch {
    /* keep the phone's own hour */
  }
  return hour < 12 ? o.morning : hour < 18 ? o.afternoon : o.evening;
}

/** Overview (rules §2 · 10): the day as the headline, the departure board, today, the money. */
export default function OverviewScreen() {
  const { trip, viewerId, canEdit } = useTrip();
  const o = useMessages().overview;
  const nowMs = useNow();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const me = trip.members.find((m) => m.user.id === viewerId)?.user.name.split(' ')[0] ?? '';
  const { data, loading, error, refetch } = useQuery(TripOverviewDocument, {
    variables: { id: trip.id },
  });
  const { width, fontScale } = useWindowDimensions();
  const [refreshing, setRefreshing] = useState(false);

  const days = useMemo(() => data?.trip?.days ?? [], [data]);
  const day = useMemo(() => {
    if (!days.length) return undefined;
    return (
      days.find((x) => x.date.slice(0, 10) === today) ??
      (today < days[0]!.date.slice(0, 10) ? days[0] : days.at(-1))
    );
  }, [days, today]);
  const agendaQuery = useQuery(DayAgendaDocument, {
    variables: { id: trip.id, dayId: day?.id ?? '' },
    skip: !day,
  });

  const startDate = trip.startDate.slice(0, 10);
  const endDate = trip.endDate.slice(0, 10);
  const tripDays = daysFrom(startDate, endDate) + 1;
  const phase = today < startDate ? 'before' : today > endDate ? 'ended' : 'during';
  const hello = o.hello(greeting(trip.timeZone, nowMs, o), me);
  const title =
    phase === 'during'
      ? o.dayOf(weekdayName(utcDay(today)), daysFrom(startDate, today) + 1, tripDays)
      : hello;
  const status =
    phase === 'during'
      ? `${hello}\u00a0· ${linePart(monthDay(utcDay(today)))}\u00a0· ${linePart(trip.destination)}`
      : phase === 'before'
        ? o.starts(inDays(today, startDate), tripDays, linePart(trip.destination))
        : o.ended(tripDays, linePart(trip.destination));

  // Without a forecast (none yet, the service is down, the trip is over) the scene's sky is plain.
  const weatherQuery = useQuery(TripWeatherDocument, {
    variables: { id: trip.id },
    skip: phase === 'ended',
    pollInterval: WEATHER_EVERY_MS,
  });
  const weather = weatherQuery.data?.trip?.weather ?? null;
  const time = nowHHMM(trip.timeZone, new Date(nowMs));
  // Before the trip the picture is of the day you arrive, which is what the forecast is about.
  const light = phase === 'before' ? 'day' : lightAt(time, weather);
  const onSky = light === 'night' ? colors.surface : colors.ink;

  const refetchTripDates = useRefetchTripDates();
  const client = useApolloClient();
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetch(),
      day ? agendaQuery.refetch() : null,
      refetchTripDates(),
      // the scene does without; its failure is not the screen's
      phase === 'ended' ? null : weatherQuery.refetch().catch(() => undefined),
      // InsuranceRow's: sharing a document sends no live update.
      phase !== 'ended' && client.refetchQueries({ include: [PrivateDocumentListDocument] }),
    ]).catch(() => undefined);
    setRefreshing(false);
  };

  // The forecast's room is there before it is, so the screen below doesn't move. On a narrow phone
  // or with large text it can take two lines.
  const weatherRoom = scaledWidth(WEATHER_LINE, fontScale) * (width / fontScale < 375 ? 2 : 1);

  const header = (
    <View style={styles.hero}>
      <TripScene
        scene={sceneFor(trip.destination, trip.timeZone)}
        light={light}
        condition={weather?.condition ?? null}
      />
      <Text
        variant="headline"
        accessibilityRole="header"
        numberOfLines={2}
        color={onSky}
        style={styles.heroTitle}
      >
        {title}
      </Text>
      <Text variant="ui" color={onSky} style={styles.heroStatus}>
        {status}
      </Text>
      {phase !== 'ended' && (
        <View style={{ minHeight: weatherRoom }}>
          {weather && (
            <View style={styles.weather}>
              <WeatherIcon condition={weather.condition} night={light === 'night'} color={onSky} />
              <Text variant="ui" color={onSky} style={{ flexShrink: 1, fontFamily: font.bold }}>
                {weatherText(weather, today, time, light)}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );

  const t = data?.trip;
  let body: React.ReactNode;
  if (!t && (loading || !error)) {
    body = (
      <View style={{ gap: space.l }} accessibilityLabel={o.loadingToday}>
        <Skeleton tone={colors.signRaised} style={{ height: 196, borderRadius: radius.card }} />
        <Skeleton style={{ height: 220, borderRadius: radius.card }} />
        <Skeleton tone={colors.moneyTint} style={{ height: 132, borderRadius: radius.card }} />
      </View>
    );
  } else if (!t) {
    body = <ErrorBlock message={o.loadFailed} onRetry={() => refetch()} />;
  } else {
    const agenda = agendaQuery.data?.trip?.agenda ?? [];
    const dayDate = day?.date.slice(0, 10);
    const isToday = dayDate === today;
    const now = isToday
      ? nowHHMM(trip.timeZone, new Date(nowMs))
      : dayDate && dayDate < today
        ? 'past'
        : '';
    const out = agenda.map(
      (a) => asksWho(a, trip.members.length) && a.activity?.viewerJoining === false,
    );
    const states = agendaStates(
      agenda.map((a) => ({
        time: a.time,
        end: endsAt(a, dayDate ?? ''),
        part: a.activity?.partOfDay,
      })),
      now,
      // what the viewer isn't joining is never their next thing
      out,
    );
    const nextIdx = isToday ? states.indexOf('next') : -1;
    const nextToday = nextIdx >= 0 ? agenda[nextIdx]! : null;
    const during = isToday ? duringPart(agenda, states, out) : null;
    const upNext = t.upNext && Date.parse(t.upNext.startsAt) > nowMs ? t.upNext : null;
    const upNextDay = upNext
      ? (upNext.segment?.departLocal ?? upNext.booking.startLocal ?? '').slice(0, 10)
      : '';
    const reminders = t.reminders.filter((r) => Date.parse(r.targetAt) > nowMs);
    const boardBooking =
      nextToday && !(nextToday.booking && upNext && nextToday.booking.id === upNext.booking.id)
        ? null
        : upNext;
    const split = splitReminders(reminders, boardBooking?.booking.id ?? null);
    const later = !nextToday && !!upNext && upNextDay !== today;
    const balance = toNumber(t.expenseSummary.viewerBalance);
    const strip = split.others[0];

    const board =
      nextToday && !boardBooking ? (
        <PlanBoard
          time={nextToday.time}
          part={nextToday.activity?.partOfDay}
          title={nextToday.title}
          subtitle={nextToday.subtitle}
          until={nextToday.time ? untilTime(now, nextToday.time) : null}
          during={during}
          activity={nextToday.activity}
        />
      ) : boardBooking ? (
        <BookingBoard
          upNext={boardBooking}
          label={later ? o.nextBooking(localDay(upNextDay) ?? '') : o.upNext}
          plan={later ? null : nextToday?.activity}
          later={later}
          nowMs={nowMs}
          during={later ? null : during}
          reminder={
            split.board && {
              title: split.board.title,
              when: reminderWhen(split.board, trip.timeZone, nowMs),
            }
          }
        />
      ) : phase === 'ended' ? (
        <SignPanel
          title={o.endedTitle(tripDays, trip.destination.split(',')[0] ?? trip.destination)}
          body={
            balance > 0
              ? o.app.endedOwed(formatMoney(balance, trip.currency))
              : balance < 0
                ? o.app.endedOwe(formatMoney(-balance, trip.currency))
                : o.app.endedSettled
          }
        />
      ) : during ? (
        <DuringBoard during={during} />
      ) : (
        <SignPanel
          title={isToday && agenda.length > 0 ? o.todayDone : o.noDepartures}
          body={isToday && agenda.length > 0 ? o.app.todayDoneBody : o.app.noDeparturesBody}
        />
      );

    body = (
      <View style={{ gap: space.l }}>
        {strip && (
          <View style={styles.strip} accessible>
            <BellIcon size={18} color={colors.signalInk} />
            <Text variant="ui" style={{ flex: 1, fontFamily: font.bold }}>
              {inAppDirection(`${strip.title} · ${reminderWhen(strip, trip.timeZone, nowMs)}.`)}
            </Text>
          </View>
        )}
        {later ? during && <DuringBoard during={during} /> : board}
        {/* whom to call comes before the day, which can be a long scroll */}
        {phase !== 'ended' && <InsuranceRow today={today} />}
        <Timetable
          heading={
            isToday
              ? o.today
              : day
                ? o.dayHeading(day.position + 1, localDay(dayDate) ?? '')
                : o.today
          }
          agenda={agenda}
          date={dayDate ?? ''}
          states={states}
          out={out}
          loading={agendaQuery.loading && !agendaQuery.data}
          error={!!agendaQuery.error && !agendaQuery.data}
          onRetry={() => agendaQuery.refetch()}
          dayDone={isToday && agenda.length > 0 && states.every((s) => s === 'done')}
          openIdeas={trip.proposalCounts.proposed}
          canEdit={canEdit}
          tripId={trip.id}
        />
        {later && board}
        {phase !== 'ended' && (
          <>
            <BalancePanel
              balance={balance}
              currency={trip.currency}
              budgets={[
                budgetLine(t.expenseSummary.budget, trip.currency),
                // The viewer's own budget under the group's, or alone when the group has none.
                myBudgetLine(t.mySpending.budget, trip.currency),
              ].filter((l) => l !== null)}
              summary={o.app.spent(
                t.expenseSummary.expenseCount,
                formatMoney(toNumber(t.expenseSummary.total), trip.currency),
              )}
              onPress={() => router.navigate(`/trips/${trip.id}/expenses`)}
            />
            <WaitingPanel tripId={trip.id} />
          </>
        )}
        <OutsideTripBookings />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      {header}
      {body}
    </ScrollView>
  );
}

/** Large text: stack the time above its title so neither is squeezed (rules §1.6). */
function useBoardRow() {
  const { fontScale } = useWindowDimensions();
  return isLargeText(fontScale)
    ? ([styles.boardRow, { flexDirection: 'column', alignItems: 'flex-start' }] as const)
    : ([styles.boardRow] as const);
}

function SignPanel({ title, body }: { title: string; body: string }) {
  return (
    <View style={[styles.board, styles.pad]}>
      <Text variant="timetable" color={colors.surface} accessibilityRole="header">
        {title}
      </Text>
      <Text variant="ui" color={colors.signInkSoft}>
        {body}
      </Text>
    </View>
  );
}

function PlanBoard({
  time,
  part,
  title,
  subtitle,
  until,
  during,
  activity,
}: {
  time?: string | null;
  part?: PartOfDay | null;
  title: string;
  subtitle?: string | null;
  /** Null for a part of the day: nobody said when it starts. */
  until: string | null;
  /** Today's plans for the part of the day that's on. */
  during: During | null;
  /** Null for a booking without leg details. */
  activity?: During['plans'][number]['activity'];
}) {
  const row = useBoardRow();
  const o = useMessages().overview;
  const { trip } = useTrip();
  const way = activity && activityDirections(activity, trip.destination, todayIn(trip.timeZone));
  const name = (
    <Text variant="timetable" color={colors.surface} style={{ fontFamily: font.extrabold }}>
      {title}
    </Text>
  );
  return (
    <View style={styles.board}>
      <View style={styles.boardHead}>
        <Text variant="meta" color={colors.signInkSoft} style={{ fontFamily: font.bold }}>
          {o.app.upNextPlan}
        </Text>
        {until && (
          <Text variant="meta" color={colors.signal} style={{ fontFamily: font.bold }}>
            {o.startsIn(until)}
          </Text>
        )}
      </View>
      <View style={[styles.pad, ...row]}>
        {/* a word is wider than a time: it steps down so the title keeps its room */}
        <Text variant={time ? 'board' : 'headline'} color={colors.signal} numberOfLines={1}>
          {whenText({ startTime: time, partOfDay: part })}
        </Text>
        <View style={{ flex: 1, gap: 4 }}>
          {activity ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.navigate(`/trips/${trip.id}/itinerary?activity=${activity.id}&from=overview`)
              }
              style={styles.boardTitle}
            >
              {name}
            </Pressable>
          ) : (
            name
          )}
          {subtitle ? (
            <Text variant="ui" color={colors.signInkSoft}>
              {subtitle}
            </Text>
          ) : null}
          {(way || !!activity?.backups.length) && (
            <View style={styles.boardLink}>
              {way && (
                <SignLink
                  label={o.directions}
                  name={`${o.directions}, ${title}`}
                  hint={o.app.opensMaps}
                  onPress={() => void Linking.openURL(way)}
                />
              )}
              {activity && <SignBackups plan={activity} title={title} />}
            </View>
          )}
        </View>
      </View>
      {during && <DuringPlans during={during} label={o.alsoUntil(during.end)} />}
    </View>
  );
}

function BookingBoard({
  upNext,
  label,
  plan,
  later,
  nowMs,
  reminder,
  during,
}: {
  upNext: UpNext;
  label: string;
  /** The plan it stands for, when it has one. */
  plan?: During['plans'][number]['activity'];
  later: boolean;
  nowMs: number;
  reminder?: { title: string; when: string } | undefined;
  during: During | null;
}) {
  const row = useBoardRow();
  const o = useMessages().overview;
  const { trip } = useTrip();
  const today = todayIn(trip.timeZone, new Date(nowMs));
  const { booking: b, segment: s } = upNext;
  const type = BOOKING_TYPES[b.type];
  const route = directions(b, s);
  const verb = b.type === 'FLIGHT' ? o.departs : b.type === 'STAY' ? o.checkIn : o.startsVerb;
  const time = s ? localTime(s.departLocal) : localTime(b.startLocal);
  const flightTime = s?.arrivesAt ? duration(s.departsAt, s.arrivesAt) : null;
  const leaveAhead = s ? Date.parse(s.departsAt) - LEAVE_BEFORE_MS > nowMs : false;
  const leave = b.type === 'FLIGHT' && s && leaveAhead ? leaveBy(s.departLocal) : null;
  const routeTitle = s
    ? `${s.fromName ?? s.fromCode ?? ''} → ${s.toName ?? s.toCode ?? ''}`
    : b.title;
  const meta = (
    s
      ? [
          [s.number, b.provider].filter(Boolean).join(' · '),
          s.arriveLocal &&
            o.arrives(`${localTime(s.arriveLocal)}${dayShift(s.departLocal, s.arriveLocal)}`),
          flightTime,
        ]
      : [localDay(b.startLocal), b.location ?? b.provider]
  )
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.board} accessibilityLabel={`${label}, ${type.label}`}>
      <View style={styles.boardHead}>
        <Text variant="meta" color={colors.signInkSoft} style={{ fontFamily: font.bold }}>
          {label} · {type.label}
        </Text>
        <Text
          variant="meta"
          color={later ? colors.signInkSoft : colors.signal}
          style={{ fontFamily: font.bold }}
        >
          {/* with only a date there's no hour to count down to: "tomorrow", "in 12 days" */}
          {o.verbWhen(
            verb,
            time
              ? countdown(upNext.startsAt, nowMs)
              : inDays(today, localDate(b.startLocal) || today),
          )}
        </Text>
      </View>
      <View style={[styles.pad, { gap: space.m }]}>
        <View style={row}>
          <Text
            numberOfLines={1}
            variant={later ? 'timetable' : 'board'}
            color={later ? colors.surface : colors.signal}
            style={{ fontFamily: font.extrabold }}
          >
            {time ?? '—'}
          </Text>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="timetable" color={colors.surface} style={{ fontFamily: font.extrabold }}>
              {routeTitle}
            </Text>
            {meta ? (
              <Text variant="ui" color={colors.signInkSoft}>
                {meta}
              </Text>
            ) : null}
            {reminder && (
              <Text variant="ui" color={colors.surface}>
                {inAppDirection(`${reminder.title} · ${reminder.when}`)}
              </Text>
            )}
          </View>
        </View>
        {(b.confirmationCode || leave) && (
          <View style={styles.codeRow}>
            {b.confirmationCode ? (
              <View
                style={styles.code}
                accessible
                accessibilityLabel={o.app.code(b.confirmationCode.split('').join(' '))}
              >
                <Text selectable style={styles.codeText}>
                  {b.confirmationCode}
                </Text>
              </View>
            ) : (
              <View />
            )}
            {leave && (
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="label" color={colors.signInkSoft} style={{ letterSpacing: 0 }}>
                  {o.leaveBy}
                </Text>
                <Text variant={later ? 'timetable' : 'headline'} color={colors.surface}>
                  {later ? `${localDay(s?.departLocal)?.split(',')[0] ?? ''} ` : ''}
                  {leave}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
      {during && <DuringPlans during={during} label={o.alsoUntil(during.end)} />}
      <View style={styles.boardFoot}>
        {route && (
          <SignLink
            label={o.directions}
            hint={o.app.opensMaps}
            onPress={() => void Linking.openURL(route.url)}
          />
        )}
        {plan && <SignBackups plan={plan} title={b.title} />}
        {b.bookingUrl && (
          <SignLink
            label={o.manage}
            hint={o.app.opensSite}
            onPress={() => void Linking.openURL(b.bookingUrl!)}
          />
        )}
      </View>
    </View>
  );
}

type During = NonNullable<
  ReturnType<typeof duringPart<NonNullable<DayAgendaQuery['trip']>['agenda'][number]>>
>;

/** The board with nothing next today: what the part of the day that's on still holds. */
function DuringBoard({ during }: { during: During }) {
  const o = useMessages().overview;
  return (
    <View style={styles.board}>
      <Text
        variant="timetable"
        color={colors.surface}
        accessibilityRole="header"
        style={styles.pad}
      >
        {o.anyTimeUntil(during.end)}
      </Text>
      <DuringPlans during={during} />
    </View>
  );
}

/** On the board: plans for the part of the day that's on. Nobody said when, so any time until it ends. */
function DuringPlans({ during, label }: { during: During; label?: string }) {
  const o = useMessages().overview;
  const { trip } = useTrip();
  return (
    <View style={styles.during}>
      {label && (
        <Text variant="meta" color={colors.signInkSoft} style={{ fontFamily: font.bold }}>
          {label}
        </Text>
      )}
      {during.plans.map((p) => {
        const way =
          p.activity && activityDirections(p.activity, trip.destination, todayIn(trip.timeZone));
        return (
          <View
            key={p.activity?.id}
            style={p.activity?.backups.length ? undefined : styles.duringRow}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.navigate(
                  `/trips/${trip.id}/itinerary?activity=${p.activity?.id}&from=overview`,
                )
              }
              style={p.activity?.backups.length ? styles.boardTitle : styles.duringTitle}
            >
              <Text variant="strong" color={colors.surface}>
                {p.title}
              </Text>
            </Pressable>
            {/* a backup's name needs the room, so the links go under the title */}
            <View style={styles.duringLinks}>
              {way && (
                <SignLink
                  label={o.directions}
                  name={`${o.directions}, ${p.title}`}
                  hint={o.app.opensMaps}
                  onPress={() => void Linking.openURL(way)}
                />
              )}
              {p.activity && <SignBackups plan={p.activity} title={p.title} />}
            </View>
          </View>
        );
      })}
      {during.more > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate(`/trips/${trip.id}/itinerary`)}
          style={styles.duringTitle}
        >
          <Text variant="ui" color={colors.signInkSoft} style={{ fontFamily: font.bold }}>
            {o.moreToday(during.more)}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** What else could be done then. Opens the backup, or the plan when there are more. */
function SignBackups({
  plan,
  title,
}: {
  plan: NonNullable<During['plans'][number]['activity']>;
  title: string;
}) {
  const t = useMessages().itinerary.backups;
  const { id } = useTrip().trip;
  const n = plan.backups.length;
  if (n === 0) return null;
  const only = n === 1 ? plan.backups[0]! : null;
  return (
    <SignLink
      label={only ? t.named(only.title) : t.count(n)}
      name={only ? undefined : `${t.count(n)}${t.forTitle(title)}`}
      onPress={() =>
        router.navigate(`/trips/${id}/itinerary?activity=${only?.id ?? plan.id}&from=overview`)
      }
    />
  );
}

function SignLink({
  label,
  name = label,
  hint,
  onPress,
}: {
  label: string;
  name?: string;
  hint?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={name}
      accessibilityHint={hint}
      onPress={onPress}
      style={styles.signLink}
    >
      <Text variant="ui" color={colors.surface} style={{ fontFamily: font.bold }}>
        {label}
      </Text>
    </Pressable>
  );
}

function Timetable({
  heading,
  agenda,
  date,
  states,
  out,
  loading,
  error,
  onRetry,
  dayDone,
  openIdeas,
  canEdit,
  tripId,
}: {
  heading: string;
  agenda: NonNullable<DayAgendaQuery['trip']>['agenda'];
  /** The day shown, "YYYY-MM-DD". */
  date: string;
  states: AgendaState[];
  /** Per row: the viewer said they're not joining. */
  out: boolean[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  dayDone: boolean;
  openIdeas: number;
  canEdit: boolean;
  tripId: string;
}) {
  const o = useMessages().overview;
  const free =
    openIdeas > 0
      ? {
          label: o.ideasWaiting(openIdeas),
          onPress: () => router.navigate(`/trips/${tripId}/proposals`),
        }
      : canEdit
        ? {
            label: o.addToItinerary,
            onPress: () => router.navigate(`/trips/${tripId}/itinerary`),
          }
        : undefined;
  return (
    <View style={styles.panel}>
      <Text variant="title" accessibilityRole="header" style={styles.panelHead}>
        {heading}
      </Text>
      {loading ? (
        <AgendaSkeleton />
      ) : error ? (
        <View style={{ padding: space.m }}>
          <ErrorBlock message={o.dayLoadFailed} onRetry={onRetry} />
        </View>
      ) : agenda.length === 0 ? (
        <View style={{ padding: space.m }}>
          <EmptyBlock message={o.nothingPlanned} action={free} />
        </View>
      ) : (
        <>
          {agenda.map((a, i) => (
            <AgendaRow
              key={`${a.kind}-${a.booking?.id ?? a.activity?.id ?? i}`}
              item={a}
              state={states[i]}
              out={out[i]}
              end={endsAt(a, date)}
              first={i === 0}
            />
          ))}
          {dayDone && (
            <View
              style={[
                styles.row,
                styles.hairline,
                { flexDirection: 'column', alignItems: 'flex-start' },
              ]}
            >
              <Text variant="strong">{o.restFree}</Text>
              {free && (
                <Pressable
                  accessibilityRole="link"
                  onPress={free.onPress}
                  style={{ minHeight: TOUCH, justifyContent: 'center' }}
                >
                  <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                    {free.label}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
}

function BalancePanel({
  balance,
  currency,
  budgets,
  summary,
  onPress,
}: {
  balance: number;
  currency: string;
  budgets: { label: string; value: string }[];
  summary: string;
  onPress: () => void;
}) {
  const o = useMessages().overview;
  const owe = balance < 0;
  const figure = formatMoney(balance, currency, true);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={o.app.balanceLabel(figure)}
      accessibilityHint={[summary, ...budgets.map((b) => `${b.label}, ${b.value}`)].join('. ')}
      onPress={onPress}
      style={[styles.balance, { backgroundColor: owe ? colors.negativeInk : colors.money }]}
    >
      <Text variant="ui" color={colors.surface} style={{ fontFamily: font.bold }}>
        {o.yourBalance}
      </Text>
      <Text variant="count" color={colors.surface}>
        {figure}
      </Text>
      <Text variant="ui" color={colors.surface}>
        {owe ? o.app.oweGroup : balance > 0 ? o.app.groupOwes : o.app.settled} · {summary}
      </Text>
      {budgets.length > 0 && (
        // The budgets' one number for today, so nobody has to open Expenses for it.
        <View style={styles.budgetLines}>
          {budgets.map((b) => (
            <View key={b.label} style={styles.budgetLine}>
              <Text variant="ui" color={colors.surface} style={{ fontFamily: font.semibold }}>
                {b.label}
              </Text>
              <Text variant="strong" color={colors.surface} numberOfLines={1}>
                {b.value}
              </Text>
            </View>
          ))}
        </View>
      )}
    </Pressable>
  );
}

function WaitingPanel({ tripId }: { tripId: string }) {
  const { trip } = useTrip();
  const o = useMessages().overview;
  const ideas = trip.proposalCounts.proposed;
  const { total, needsDetails } = trip.bookingStats;
  return (
    <View style={[styles.panel, { paddingHorizontal: space.m }]}>
      <Text variant="title" accessibilityRole="header" style={{ paddingVertical: space.m - 4 }}>
        {o.waitingOnGroup}
      </Text>
      <WaitingRow
        mark={colors.vote}
        label={o.openIdeas}
        note={ideas ? o.app.voteToPlan : o.nothingToVote}
        count={ideas}
        countColor={colors.vote}
        onPress={() => router.navigate(`/trips/${tripId}/proposals`)}
      />
      {total > 0 && (
        <WaitingRow
          mark={needsDetails ? colors.negative : colors.accent}
          label={o.bookings}
          note={needsDetails ? o.missingDetails : o.allConfirmed}
          count={needsDetails || total}
          countColor={needsDetails ? colors.negativeInk : colors.accentStrong}
          onPress={() => router.navigate(`/trips/${tripId}/bookings`)}
        />
      )}
    </View>
  );
}

function WaitingRow({
  mark,
  label,
  note,
  count,
  countColor,
  onPress,
}: {
  mark: string;
  label: string;
  note: string;
  count: number;
  countColor: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}, ${count}, ${note}`}
      onPress={onPress}
      style={[styles.waiting, styles.hairline]}
    >
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: mark }} />
      <View style={{ flex: 1 }}>
        <Text variant="strong" style={{ fontFamily: font.extrabold }}>
          {label}
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          {note}
        </Text>
      </View>
      <Text variant="timetable" color={countColor} style={{ fontFamily: font.extrabold }}>
        {count}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The scene runs from edge to edge under the header; the first panel overlaps its bottom.
  hero: {
    minHeight: 250,
    marginTop: -space.l,
    marginHorizontal: -space.m,
    marginBottom: -(space.l + 22),
    paddingTop: space.l,
    paddingHorizontal: space.m,
    // room for the drawing under text of any size
    paddingBottom: SCENE_HEIGHT - TEXT.y + space.xs,
    gap: space.xs,
  },
  // the end of the line is the moon's, as white as the text at night
  heroTitle: { paddingEnd: 36 },
  // clear of the landmark
  heroStatus: { marginEnd: BLOCK - TEXT.right - space.m },
  weather: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    marginEnd: BLOCK - TEXT.right - space.m,
  },
  content: { padding: space.m, paddingTop: space.l, paddingBottom: space.xl, gap: space.l },
  strip: {
    flexDirection: 'row',
    gap: space.m - 4,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.m - 4,
  },
  board: { backgroundColor: colors.sign, borderRadius: radius.card, overflow: 'hidden' },
  boardHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space.s,
    paddingHorizontal: space.m + 4,
    paddingVertical: space.m - 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.signRaised,
  },
  during: {
    borderTopWidth: 1,
    borderTopColor: colors.signRaised,
    paddingStart: space.m + 4,
    paddingEnd: space.m - 4,
    paddingVertical: space.s,
  },
  duringRow: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  // its text lines up with the title above it
  boardLink: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'flex-start',
    marginStart: -space.s,
    marginBottom: -space.s,
  },
  duringLinks: { flexDirection: 'row', flexWrap: 'wrap', marginStart: -space.s },
  boardTitle: { minHeight: TOUCH, justifyContent: 'center' },
  signLink: {
    maxWidth: '100%',
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.s,
  },
  duringTitle: { flex: 1, minHeight: TOUCH, justifyContent: 'center' },
  pad: { paddingHorizontal: space.m + 4, paddingVertical: space.m + 4, gap: space.s },
  boardRow: { flexDirection: 'row', alignItems: 'center', gap: space.m + 4 },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  code: {
    backgroundColor: colors.surface,
    borderRadius: radius.chip,
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.m - 4,
  },
  codeText: {
    fontFamily: 'monospace',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1.8,
    color: colors.sign,
  },
  boardFoot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: space.s,
    paddingHorizontal: space.s,
    borderTopWidth: 1,
    borderTopColor: colors.signRaised,
  },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 4,
  },
  panelHead: { paddingHorizontal: space.m, paddingVertical: space.m - 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.m,
    paddingHorizontal: space.m,
    paddingVertical: space.m - 4,
  },
  hairline: { borderTopWidth: 1, borderTopColor: colors.border },
  nowRow: { backgroundColor: colors.signalTint },
  chips: { flexDirection: 'row', gap: space.s, alignItems: 'center' },
  chip: { borderRadius: radius.chip, paddingHorizontal: 6, paddingVertical: 2 },
  chipBooked: { backgroundColor: colors.accentTint },
  chipPlan: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.accentStrong },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillNow: { backgroundColor: colors.signal },
  pillNext: { borderWidth: 1, borderColor: colors.accentStrong },
  balance: { borderRadius: radius.card, padding: space.m + 4, gap: space.xs },
  budgetLines: {
    gap: space.xs,
    marginTop: space.xs,
    paddingTop: space.s,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.3)',
  },
  budgetLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space.s,
  },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space.m - 4, minHeight: 64 },
});
