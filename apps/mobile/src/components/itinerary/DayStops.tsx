import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useMessages } from '../../lib/language';
import {
  BOOKING_TYPES,
  bookedLine,
  bookingsAmong,
  legEnds,
  legRoute,
  stopFits,
  stopLength,
  stopWhen,
  timeRange,
  wayText,
  type AgendaState,
  type RoutePlace,
} from '../../lib/shared';
import { isLargeText, unbroken } from '../../lib/textScale';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { ChevronRightIcon, ExternalIcon } from '../Icons';
import { LivePill } from '../LivePill';
import { Text } from '../Text';
import type { DayPlan, TravelLeg } from './dayPlan';
import { DoneFold } from './DoneFold';
import { IssueNotes, type PlanIssue } from './IssueNotes';
import { useOpenMaps } from './useOpenMaps';

type Stop = DayPlan['stops'][number];

/** A booking no plan stands for (a show, a sight): a fixed point of the day. */
export interface FixedBooking {
  key: string;
  booking: { id: string; type: keyof typeof BOOKING_TYPES };
  title: string;
  /** What it is part of: the rental behind a pick-up or a return. */
  detail: string | null;
  start: string | null;
  end: string | null;
}

/**
 * The day in time order (rules §2 · 03 Day plan): a card per stop with what doesn't work about it,
 * the day's bookings in their time slots, and the way from one to the next between them. Today it
 * starts at what's on now or next; what's over is folded away above it.
 */
export function DayStops({
  plan,
  issues,
  bookings,
  stayPlace,
  home,
  moves,
  isAhead,
  stateOf,
  onOpen,
  onOpenBooking,
  onChangeTime,
  onBackups,
  onMove,
}: {
  plan: DayPlan;
  issues: readonly PlanIssue[];
  bookings: readonly FixedBooking[];
  /** Where the group wakes up: where the first travel row starts. */
  stayPlace: RoutePlace | null;
  /** Where it sleeps, another one on a day it moves: where the last one ends. */
  home: { title: string; place?: RoutePlace | null } | null;
  moves: boolean;
  isAhead: (stop: Stop) => boolean;
  /** Today, what each one is right now; nothing on another day. */
  stateOf: (item: { stop: Stop } | { booking: FixedBooking }) => AgendaState | undefined;
  onOpen: (stop: Stop) => void;
  onOpenBooking: (bookingId: string) => void;
  /** Editors only: another time, for a plan whose own doesn't work. */
  onChangeTime?: (stop: Stop) => void;
  /** What to do about the weather that falls on a plan: its backups (or a first one), or another day. */
  onBackups: (stop: Stop) => { label: string; onPress: () => void } | undefined;
  onMove?: (stop: Stop) => void;
}) {
  const t = useMessages().itinerary.dayPlan;
  const { before, after } = bookingsAmong(plan.stops, bookings);
  const ends = legEnds(
    plan.stops,
    stayPlace,
    [...before, after].map((list) => list.length > 0),
  );
  const [showOver, setShowOver] = useState(false);
  const rows = [
    ...plan.stops.flatMap((stop, i) => [
      ...before[i]!.map((booking) => ({ booking })),
      { stop, from: ends.from[i] ?? null, via: ends.via[i] ?? null, first: i === 0 },
    ]),
    ...after.map((booking) => ({ booking })),
  ].map((row) => ({ row, state: stateOf(row) }));
  const over = rows.filter((r) => r.state === 'done').length;
  // the one that comes next leads, unless something is on now
  const nextLeads = !rows.some((r) => r.state === 'now');
  return (
    <View>
      {over > 0 && (
        <DoneFold count={over} open={showOver} onToggle={() => setShowOver((v) => !v)} />
      )}
      {rows.map(({ row, state }) => {
        if (state === 'done' && !showOver) return null;
        const standing = { state, outlined: state === 'next' && !nextLeads };
        if ('booking' in row)
          return (
            <BookingRow
              key={row.booking.key}
              booking={row.booking}
              {...standing}
              onOpen={() => onOpenBooking(row.booking.booking.id)}
            />
          );
        const { stop: s, from, via, first } = row;
        return (
          <View key={s.activity.id}>
            {s.travel && (
              <TravelRow
                leg={s.travel}
                text={wayText(s.travel, first, via)}
                from={from}
                to={s.activity.place}
                toName={s.activity.title}
              />
            )}
            <StopCard
              stop={s}
              {...standing}
              ahead={isAhead(s)}
              issues={issues.filter((x) => x.activityId === s.activity.id)}
              onOpen={() => onOpen(s)}
              onChangeTime={onChangeTime && (() => onChangeTime(s))}
              backups={onBackups(s)}
              onMove={onMove && (() => onMove(s))}
            />
          </View>
        );
      })}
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
    </View>
  );
}

/** The way to the next stop: the whole row opens it in Google Maps, the way it says to go. */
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
  const openMaps = useOpenMaps();
  const large = isLargeText(useWindowDimensions().fontScale);
  const link = from && to && (
    <View style={styles.directions}>
      <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
        {msgs.overview.directions}
      </Text>
      <ExternalIcon size={16} color={colors.accentStrong} />
    </View>
  );
  const words = (
    <>
      {/* a dashed box cut to its first edge: Android draws no dashes on one side alone */}
      <View style={styles.rail}>
        <View style={styles.dashes} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="meta" color={colors.inkMuted}>
          {text}
        </Text>
        {large && link}
      </View>
    </>
  );
  if (!from || !to) return <View style={styles.travel}>{words}</View>;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${text}. ${msgs.overview.directions}${msgs.itinerary.sheet.directionsFor(toName)}, ${msgs.itinerary.route.opens}`}
      onPress={() => openMaps(legRoute(from, to, leg.mode))}
      style={({ pressed }) => [styles.travel, pressed && { opacity: 0.7 }]}
    >
      {words}
      {!large && link}
    </Pressable>
  );
}

/** Where a stop or a booking stands today. */
interface Standing {
  state?: AgendaState;
  /** Next, while something else is on. */
  outlined: boolean;
}

/** The pill over its time; a finished one says so to screen readers, where others see it muted. */
function Live({ state, outlined }: Standing) {
  if (state !== 'now' && state !== 'next') return null;
  return (
    <View style={styles.live}>
      <LivePill state={state} outlined={outlined} />
    </View>
  );
}

const useStateWord = (state?: AgendaState) => {
  const o = useMessages().overview;
  const word =
    state === 'done'
      ? o.stateDone
      : state === 'now'
        ? o.stateNow
        : state === 'next'
          ? o.stateNext
          : null;
  return word ? `${word}, ` : '';
};

function StopCard({
  stop: s,
  state,
  outlined,
  ahead,
  issues,
  onOpen,
  onChangeTime,
  backups,
  onMove,
}: {
  stop: Stop;
  ahead: boolean;
  issues: readonly PlanIssue[];
  onOpen: () => void;
  onChangeTime?: () => void;
  backups?: { label: string; onPress: () => void };
  onMove?: () => void;
} & Standing) {
  const it = useMessages().itinerary;
  const t = it.dayPlan;
  const blocked = issues.some((i) => i.blocking);
  const fits = stopFits(s, ahead, blocked);
  const stateWord = useStateWord(state);
  const inWeather = issues.some((i) => i.weather);
  const actions = [
    onChangeTime &&
      blocked &&
      !s.activity.booking && { label: t.changeTime, onPress: onChangeTime },
    inWeather && backups,
    // a booking's time is fixed
    inWeather && !s.activity.booking && onMove && { label: it.moveToAnother, onPress: onMove },
  ].filter((a) => !!a);
  const about = `${stopWhen(s)}${fits ? `, ${fits}` : ''}, ${s.activity.title}, ${stopLength(s)}`;
  return (
    <View style={[styles.card, blocked && styles.cardBad]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${stateWord}${about}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.7 }]}
      >
        <View style={{ flex: 1 }}>
          <Live state={state} outlined={outlined} />
          <Text
            variant="strong"
            color={state === 'done' ? colors.inkMuted : colors.accentStrong}
            style={styles.when}
          >
            {unbroken(stopWhen(s))}
            {fits && (
              <Text variant="meta" color={colors.inkMuted}>
                {' · '}
                {fits}
              </Text>
            )}
          </Text>
          <Text variant="strong" color={state === 'done' ? colors.inkMuted : colors.ink}>
            {s.activity.title}
          </Text>
          <Text variant="meta" color={colors.inkMuted}>
            {stopLength(s)}
          </Text>
        </View>
        <ChevronRightIcon size={16} color={colors.inkMuted} />
      </Pressable>
      <IssueNotes issues={issues} />
      {actions.length > 0 && (
        <View style={styles.actions}>
          {actions.map(({ label, onPress }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={`${label}${t.editFor(s.activity.title)}`}
              onPress={onPress}
              style={({ pressed }) => [styles.edit, pressed && { opacity: 0.7 }]}
            >
              <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Not moved or retimed by Arrange this day. */
function BookingRow({
  booking: b,
  state,
  outlined,
  onOpen,
}: {
  booking: FixedBooking;
  onOpen: () => void;
} & Standing) {
  const it = useMessages().itinerary;
  const stateWord = useStateWord(state);
  const type = BOOKING_TYPES[b.booking.type];
  const when = b.start
    ? b.end && b.end !== b.start
      ? timeRange(b.start, b.end)
      : b.start
    : it.timeMissing;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${stateWord}${it.bookingSr(type.label)}${b.title}, ${when}. ${bookedLine(b)}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
    >
      <Live state={state} outlined={outlined} />
      <Text
        variant="strong"
        color={state === 'done' ? colors.inkMuted : colors.accentStrong}
        style={styles.when}
        numberOfLines={1}
      >
        {when}
      </Text>
      <View style={styles.booked}>
        <View style={styles.chip}>
          <Text variant="label" color={colors.accentStrong} style={{ letterSpacing: 0.4 }}>
            {type.code}
          </Text>
        </View>
        <Text
          variant="strong"
          color={state === 'done' ? colors.inkMuted : colors.ink}
          style={{ flex: 1 }}
        >
          {b.title}
        </Text>
        <ChevronRightIcon size={16} color={colors.inkMuted} />
      </View>
      <Text variant="meta" color={colors.inkMuted}>
        {bookedLine(b)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  travel: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingStart: space.m,
    // its link ends in line with the cards' buttons
    paddingEnd: space.m,
  },
  directions: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  rail: { width: 2, alignSelf: 'stretch', overflow: 'hidden', marginEnd: space.xs },
  dashes: {
    position: 'absolute',
    top: -2,
    bottom: -2,
    start: 0,
    width: space.s,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
  },
  card: {
    marginVertical: space.xs,
    paddingHorizontal: space.m,
    paddingVertical: space.m - 4,
    gap: space.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardBad: { borderColor: colors.attention },
  head: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.m - 4 },
  live: { flexDirection: 'row' },
  when: { fontFamily: font.extrabold },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m },
  edit: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center' },
  booked: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  chip: {
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.accentTint,
  },
});
