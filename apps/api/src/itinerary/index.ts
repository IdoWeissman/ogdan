/**
 * The Itinerary module: where every booking and scheduled plan sits on the trip's days
 * (docs/adr/0002, GLOSSARY "Itinerary"). Pure: plain values in, the whole itinerary out.
 * Everything that shows or reasons about a day reads it instead of placing bookings itself.
 */
import type { Activity, BookingSegment } from '../generated/prisma/client.js';
import { timedParts } from '../bookings/service.js';
import type { BookingModel, CarRentalDayModel, StayNightModel } from '../graphql/models.js';
import { daysBetween, localDate, localTime, toMinutes } from '../lib/time.js';
import { matchBooking } from './match.js';
import { PART_OF_DAY, placedAt } from './partOfDay.js';

/** The fields of a plan (activity) the itinerary reads. */
export type PlanLike = Pick<
  Activity,
  'id' | 'dayId' | 'status' | 'position' | 'startTime' | 'partOfDay' | 'title' | 'location'
> & {
  durationMinutes?: number | null;
  backups?: Pick<Activity, 'id' | 'title' | 'location' | 'startTime'>[];
};

export interface ItineraryInput<P extends PlanLike = Activity> {
  trip: { timeZone: string; startDate: Date; endDate: Date };
  /** The trip's days (any order). */
  days: { id: string; date: Date }[];
  bookings: BookingModel[];
  /** Plans of the trip; only scheduled ones with a day are placed. */
  plans: P[];
}

/** One row of an itinerary day. A booking entry may carry the plan that stands for it. */
export type Entry<P extends PlanLike = Activity> =
  | {
      kind: 'BOOKING' | 'CHECK_IN' | 'CHECK_OUT' | 'PICK_UP' | 'DROP_OFF';
      /** Local "HH:mm" in `zone`. */
      time: string | null;
      /** The zone the entry is placed in: the leg's departure zone, else the booking's, else the trip's. */
      zone: string;
      booking: BookingModel;
      /** The flight or train leg this entry is, if any. */
      segment: BookingSegment | null;
      plan: P | null;
    }
  | { kind: 'PLAN'; time: string | null; booking: null; segment: null; plan: P };

type BookingEntry = Extract<Entry, { booking: BookingModel }>;

export interface ItineraryDay<P extends PlanLike = Activity> {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** Where the group sleeps that night, or the stay checked out of that morning. */
  stay: StayNightModel | null;
  /** On a day the group moves: where it sleeps that night, `stay` being where it woke up. */
  nextStay: StayNightModel | null;
  /** The rental car the group has that day, pick-up and return days included. */
  carRental: CarRentalDayModel | null;
  /** In the one itinerary order (timed by time, booking first, parts of the day among them; untimed plans; untimed bookings). */
  entries: Entry<P>[];
}

/** How far past the trip's dates a booking may fall and still be a near miss (GLOSSARY). */
export const NEAR_MISS_DAYS = 2;

export interface Itinerary<P extends PlanLike = Activity> {
  days: ItineraryDay<P>[];
  /** Bookings with a day at most NEAR_MISS_DAYS outside the trip: the dates are probably wrong. */
  nearMiss: BookingModel[];
  /** Bookings with a day further outside: listed apart, and they don't stretch `datesToFit`. */
  outside: BookingModel[];
  /** The smallest dates that keep the trip and every near miss; null when they already fit. */
  datesToFit: { startDate: string; endDate: string } | null;
  day(id: string): ItineraryDay<P> | null;
  /** The booking a scheduled plan stands for, if it was paired with one; or a backup, once replaced. */
  bookingOf(planId: string): BookingModel | null;
  /**
   * What was booked for the hour the group now does this plan instead: the booking of one of its
   * backups. It's still booked, but not on the day: nobody goes there.
   */
  replacedEntryOf(planId: string): BookingEntry | null;
  /** Whether a plan is done instead of that booking (on the day of that leg). */
  isReplaced(bookingId: string, segmentId?: string | null): boolean;
}

/** Placed in the zone the booking happens in: the leg's departure zone, the booking's, the trip's. */
function placedEntries(b: BookingModel, tripZone: string) {
  const zone = b.timeZone ?? tripZone;
  if (b.type === 'STAY' || b.type === 'CAR_RENTAL') {
    // Both ends of a stay or a car rental are on the itinerary: arriving and leaving matter.
    const stay = b.type === 'STAY';
    const ends = [
      {
        kind: stay ? ('CHECK_IN' as const) : ('PICK_UP' as const),
        at: b.startsAt,
        timed: b.startHasTime,
      },
      {
        kind: stay ? ('CHECK_OUT' as const) : ('DROP_OFF' as const),
        at: b.endsAt,
        timed: b.endHasTime,
      },
    ];
    return ends.flatMap(({ kind, at, timed }) =>
      at
        ? [
            {
              date: localDate(at, zone),
              kind,
              time: timed ? localTime(at, zone) : null,
              zone,
              segment: null,
            },
          ]
        : [],
    );
  }
  return timedParts(b).map((p) => {
    const z = p.segment?.departTz ?? zone;
    return {
      date: localDate(p.at, z),
      kind: 'BOOKING' as const,
      time: p.timed ? localTime(p.at, z) : null,
      zone: z,
      segment: p.segment,
    };
  });
}

function carRentalOn(
  bookings: BookingModel[],
  date: string,
  tripZone: string,
): CarRentalDayModel | null {
  for (const b of bookings) {
    if (b.type !== 'CAR_RENTAL' || b.status === 'CANCELLED' || !b.startsAt || !b.endsAt) continue;
    const zone = b.timeZone ?? tripZone;
    const pickUp = localDate(b.startsAt, zone);
    const dropOff = localDate(b.endsAt, zone);
    if (date < pickUp || date > dropOff) continue;
    return {
      booking: b,
      day: daysBetween(pickUp, date) + 1,
      days: daysBetween(pickUp, dropOff) + 1,
      isPickUp: date === pickUp,
      isDropOff: date === dropOff,
    };
  }
  return null;
}

function staysOn(
  bookings: BookingModel[],
  date: string,
  tripZone: string,
): Pick<ItineraryDay, 'stay' | 'nextStay'> {
  const stays = bookings.flatMap((b): StayNightModel[] => {
    if (b.type !== 'STAY' || b.status === 'CANCELLED' || !b.startsAt || !b.endsAt) return [];
    const zone = b.timeZone ?? tripZone;
    const inDate = localDate(b.startsAt, zone);
    const outDate = localDate(b.endsAt, zone);
    if (date < inDate || date > outDate) return [];
    const isCheckOut = date === outDate;
    return [
      {
        booking: b,
        nights: Math.max(1, daysBetween(inDate, outDate)),
        night: isCheckOut ? 0 : daysBetween(inDate, date) + 1,
        isCheckIn: date === inDate,
        isCheckOut,
      },
    ];
  });
  // A night away while another stay is kept: the group sleeps at the one it came to last.
  const latest = (list: StayNightModel[]) =>
    list.reduce<StayNightModel | null>(
      (best, s) => (best && best.booking.startsAt! >= s.booking.startsAt! ? best : s),
      null,
    );
  const wokeAt = latest(stays.filter((s) => !s.isCheckIn));
  const sleepsAt = latest(stays.filter((s) => !s.isCheckOut));
  if (wokeAt && sleepsAt && wokeAt !== sleepsAt) return { stay: wokeAt, nextStay: sleepsAt };
  return { stay: sleepsAt ?? wokeAt ?? stays[0] ?? null, nextStay: null };
}

/** Where an entry sits in the day: its time, else its plan's part of the day. */
const at = (e: Entry<PlanLike>) => e.time ?? placedAt(e.plan?.partOfDay);

/**
 * Timed by time (at the same minute: a part of the day, a booking, a plan), then untimed plans,
 * then untimed bookings.
 */
function rank(e: Entry<PlanLike>) {
  if (at(e)) return 0;
  return e.kind === 'PLAN' ? 1 : 2;
}
const tie = (e: Entry<PlanLike>) => (!e.time && at(e) ? 0 : e.kind === 'PLAN' ? 2 : 1);
function inOrder<P extends PlanLike>(entries: Entry<P>[]): Entry<P>[] {
  // Array.prototype.sort is stable: bookings keep load order, plans keep saved order.
  return entries.sort(
    (x, y) => rank(x) - rank(y) || (at(x) ?? '').localeCompare(at(y) ?? '') || tie(x) - tie(y),
  );
}

/** What a plan or booking of no set length is taken to last. */
const TYPICAL_MINUTES = 90;

/** Whether a plan is at the hours of a booking, so the group can't do both. */
function sameHours(
  plan: PlanLike,
  e: { time: string | null; zone: string; booking: BookingModel; segment: BookingSegment | null },
  date: string,
) {
  if (!e.time) return true;
  if (!plan.startTime) {
    // done instead of something with an hour, it was given that hour
    const part = plan.partOfDay && PART_OF_DAY[plan.partOfDay];
    return !!part && e.time >= part.from && e.time < part.until;
  }
  const [from, start] = [toMinutes(plan.startTime), toMinutes(e.time)];
  const over = e.segment ? e.segment.arrivesAt : e.booking.endHasTime ? e.booking.endsAt : null;
  const end = !over
    ? start + TYPICAL_MINUTES
    : localDate(over, e.zone) === date
      ? toMinutes(localTime(over, e.zone))
      : 24 * 60;
  // one that ends as it starts still takes a moment, as in the day check
  return (
    from < Math.max(end, start + 15) && start < from + (plan.durationMinutes ?? TYPICAL_MINUTES)
  );
}

const legKey = (bookingId: string, segmentId?: string | null) => `${bookingId}:${segmentId ?? ''}`;

export function composeItinerary<P extends PlanLike>(input: ItineraryInput<P>): Itinerary<P> {
  const tz = input.trip.timeZone;
  const bookings = input.bookings.filter((b) => b.status !== 'CANCELLED');

  const placed = new Map<string, Entry<P>[]>();
  for (const b of bookings) {
    for (const { date, ...p } of placedEntries(b, tz)) {
      const list = placed.get(date) ?? [];
      list.push({ ...p, booking: b, plan: null });
      placed.set(date, list);
    }
  }

  const plansByDay = new Map<string, P[]>();
  for (const p of input.plans) {
    if (p.status !== 'SCHEDULED' || !p.dayId) continue;
    const list = plansByDay.get(p.dayId) ?? [];
    list.push(p);
    plansByDay.set(p.dayId, list);
  }

  const pairs = new Map<string, BookingModel>();
  const replaced = new Map<string, BookingEntry>();
  const replacedLegs = new Set<string>();
  const days = [...input.days]
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map((d): ItineraryDay<P> => {
      const date = d.date.toISOString().slice(0, 10);
      const entries: Entry<P>[] = [...(placed.get(date) ?? [])];
      const plans = (plansByDay.get(d.id) ?? []).sort((a, b) => a.position - b.position);
      for (const plan of plans) {
        // A plan that stands for a booking is shown once: on the booking's entry.
        const booked = matchBooking(
          plan,
          date,
          bookings,
          tz,
          plan.backups?.map((b) => b.title),
        );
        const entry = booked && entries.find((e) => e.booking?.id === booked.id && !e.plan);
        if (entry) {
          entry.plan = plan;
          pairs.set(plan.id, booked);
          continue;
        }
        entries.push({ kind: 'PLAN', time: plan.startTime, booking: null, segment: null, plan });
      }
      // Switched to a backup: what was booked is now one of the plan's backups. A flight stays, as
      // it moves the whole day.
      for (const plan of plans)
        for (const backup of plan.backups ?? []) {
          const i = entries.findIndex(
            (e) =>
              e.kind === 'BOOKING' &&
              !e.plan &&
              e.booking.type !== 'FLIGHT' &&
              sameHours(plan, e, date) &&
              matchBooking(backup, date, [e.booking], tz),
          );
          if (i < 0) continue;
          replaced.set(plan.id, entries[i] as BookingEntry);
          pairs.set(backup.id, replaced.get(plan.id)!.booking);
          // all of its legs: nobody makes the connection, or comes back from there
          const { id } = replaced.get(plan.id)!.booking;
          for (const e of entries.filter((e) => e.booking?.id === id && !e.plan)) {
            replacedLegs.add(legKey(id, e.segment?.id));
            entries.splice(entries.indexOf(e), 1);
          }
          break;
        }
      return {
        id: d.id,
        date,
        ...staysOn(bookings, date, tz),
        carRental: carRentalOn(bookings, date, tz),
        entries: inOrder(entries),
      };
    });

  // Booking days that miss the trip's dates, judged by the farthest one.
  const start = input.trip.startDate.toISOString().slice(0, 10);
  const end = input.trip.endDate.toISOString().slice(0, 10);
  const nearMiss: BookingModel[] = [];
  const outside: BookingModel[] = [];
  const fit = [start, end];
  for (const b of bookings) {
    const dates = placedEntries(b, tz).map((p) => p.date);
    const miss = Math.max(
      0,
      ...dates.map((d) => Math.max(daysBetween(d, start), daysBetween(end, d))),
    );
    if (miss === 0) continue;
    if (miss > NEAR_MISS_DAYS) {
      outside.push(b);
      continue;
    }
    nearMiss.push(b);
    fit.push(...dates);
  }
  fit.sort();
  const datesToFit =
    fit[0] === start && fit[fit.length - 1] === end
      ? null
      : { startDate: fit[0]!, endDate: fit[fit.length - 1]! };

  const byId = new Map(days.map((d) => [d.id, d]));
  return {
    days,
    nearMiss,
    outside,
    datesToFit,
    day: (id) => byId.get(id) ?? null,
    bookingOf: (planId) => pairs.get(planId) ?? null,
    replacedEntryOf: (planId) => replaced.get(planId) ?? null,
    isReplaced: (bookingId, segmentId) => replacedLegs.has(legKey(bookingId, segmentId)),
  };
}
