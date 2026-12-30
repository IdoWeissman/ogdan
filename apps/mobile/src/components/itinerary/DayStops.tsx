import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useMessages } from '../../lib/language';
import {
  BOOKING_TYPES,
  bookingsAmong,
  legEnds,
  legRoute,
  legText,
  stopEdit,
  stopFits,
  stopLength,
  stopWhen,
  timeRange,
  type AgendaState,
  type RoutePlace,
} from '../../lib/shared';
import { isLargeText, unbroken } from '../../lib/textScale';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { ChevronRightIcon, ExternalIcon } from '../Icons';
import { LivePill } from '../LivePill';
import { Text } from '../Text';
import type { DayPlan, Issue, TravelLeg } from './dayPlan';
import { DoneFold } from './DoneFold';
import { IssueNotes } from './IssueNotes';
import { useOpenMaps } from './useOpenMaps';

type Stop = DayPlan['stops'][number];

/** A booking no plan stands for (a show, a sight): a fixed point of the day. */
export interface FixedBooking {
  key: string;
  booking: { id: string; type: keyof typeof BOOKING_TYPES };
  title: string;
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
  onEdit,
}: {
  plan: DayPlan;
  issues: readonly Issue[];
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
  /** Editors only. */
  onEdit?: (stop: Stop) => void;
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
      { stop, from: ends.from[i] ?? null, first: i === 0 },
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
        const { stop: s, from, first } = row;
        return (
          <View key={s.activity.id}>
            {s.travel && (
              <TravelRow
                leg={s.travel}
                text={`${legText(s.travel)}${first ? t.fromWhereYouStay : ''}`}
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
              onEdit={onEdit && (() => onEdit(s))}
            />
          </View>
        );
      })}
      {plan.backToStay && (
        <TravelRow
          leg={plan.backToStay}
          text={(moves ? t.toNextStay : t.backToStay)(legText(plan.backToStay))}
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
  onEdit,
}: {
  stop: Stop;
  ahead: boolean;
  issues: readonly Issue[];
  onOpen: () => void;
  onEdit?: () => void;
} & Standing) {
  const t = useMessages().itinerary.dayPlan;
  const large = isLargeText(useWindowDimensions().fontScale);
  const blocked = issues.some((i) => i.blocking);
  const fits = stopFits(s, ahead, blocked);
  const edit = stopEdit(s, blocked);
  const stateWord = useStateWord(state);
  const about = `${stopWhen(s)}${fits ? `, ${fits}` : ''}, ${s.activity.title}, ${stopLength(s)}`;
  return (
    <View style={[styles.card, blocked && styles.cardBad]}>
      {/* beside large text the button would squeeze the title (§1.6) */}
      <View style={large && onEdit ? undefined : styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${stateWord}${about}`}
          onPress={onOpen}
          style={({ pressed }) => [
            styles.main,
            !(large && onEdit) && { flex: 1 },
            pressed && { opacity: 0.7 },
          ]}
        >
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
        </Pressable>
        {onEdit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${edit}${t.editFor(s.activity.title)}`}
            onPress={onEdit}
            style={({ pressed }) => [styles.edit, pressed && { opacity: 0.7 }]}
          >
            <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
              {edit}
            </Text>
          </Pressable>
        )}
        {!onEdit && (
          <View style={styles.chevron}>
            <ChevronRightIcon size={16} color={colors.inkMuted} />
          </View>
        )}
      </View>
      <IssueNotes issues={issues} />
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
      accessibilityLabel={`${stateWord}${it.bookingSr(type.label)}${b.title}, ${when}. ${it.dayPlan.bookedTimeFixed}`}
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
        {it.dayPlan.bookedTimeFixed}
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
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m - 4 },
  main: { minHeight: TOUCH, justifyContent: 'center' },
  chevron: { alignSelf: 'center' },
  live: { flexDirection: 'row' },
  when: { fontFamily: font.extrabold },
  edit: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center', alignItems: 'flex-end' },
  booked: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  chip: {
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.accentTint,
  },
});
