import { BOOKING_END, localTime } from '../../lib/bookings';
import { messagesFor } from '../../lib/i18n/messages';
import { PART_OF_DAY, partLabel, type PartOfDay } from '../../lib/partOfDay';
import type { WeatherAdvice } from '../../lib/weather';
import { canArrange, durationText, legText, timeRange } from './planText';
import { entryKey } from './timeline';

/** What the day plan's stops say, on the web and in the phone app (rules §2 · 03 Day plan). */
interface PlannedStop {
  start: string;
  end: string;
  durationMinutes: number;
  durationEstimated: boolean;
  activity: {
    startTime?: string | null;
    partOfDay?: PartOfDay | null;
    place?: unknown;
    booking?: unknown;
  };
}

const dt = () => messagesFor().itinerary.dayPlan;

/** "Morning", "11:00–12:30", or the start alone: a guessed length isn't an end time. */
export const stopWhen = ({ activity, start, end, durationEstimated }: PlannedStop): string =>
  activity.partOfDay
    ? partLabel(activity.partOfDay)
    : durationEstimated
      ? start
      : timeRange(start, end);

/**
 * "fits around 14:30", for a plan with only a part of the day: nobody chose its time, so it's said
 * only while it's still ahead, inside that part, and works out.
 */
export function stopFits(s: PlannedStop, ahead: boolean, blocked: boolean): string | null {
  const part = s.activity.partOfDay;
  if (!part || !ahead || blocked) return null;
  const { sort, until } = PART_OF_DAY[part];
  return s.start >= sort && s.start < until ? dt().fitsAround(s.start) : null;
}

/** "1 h 30 min · booked, time fixed", "About 1 h (typical)", "Length not set · any time". */
export function stopLength({ activity, durationMinutes, durationEstimated }: PlannedStop): string {
  const t = dt();
  const length = !durationEstimated
    ? durationText(durationMinutes)
    : activity.place
      ? t.typicalLength(durationText(durationMinutes))
      : t.noLength;
  const fixed = activity.booking
    ? activity.startTime
      ? t.bookedFixed
      : ` · ${lowerFirst(t.booked)}`
    : !activity.partOfDay && !activity.startTime
      ? t.anyTime
      : '';
  return `${length}${fixed}`;
}

/** What a stop's button says it's for. */
export function stopEdit(s: PlannedStop, blocked: boolean): string {
  const t = dt();
  if (s.activity.partOfDay && blocked) return t.changeTime;
  return t.edit;
}

type Leg = Parameters<typeof legText>[0];
type NewTime = Pick<PlannedStop, 'start' | 'activity'>;

/** "was 13:00", beside the time a suggested order gives a stop; null when it keeps its own. */
export const stopWas = ({ activity, start }: NewTime): string | null =>
  activity.startTime && !activity.partOfDay && activity.startTime !== start
    ? dt().was(activity.startTime)
    : null;

export type SavedTimes = readonly { id: string; startTime?: string | null }[];

/**
 * What Undo of a suggested order sends: the day's plans as they were saved (not as the day plan
 * lays them out), each with the time the order gave it, so one changed since is left alone.
 */
export const undoOrder = (before: SavedTimes, arranged: SavedTimes) =>
  before.map((a) => ({
    activityId: a.id,
    startTime: a.startTime ?? null,
    arrangedTime: arranged.find((x) => x.id === a.id)?.startTime ?? null,
  }));

/** For words joined onto others; a title inside them keeps its capitals. */
export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const legWithStart = (leg: Leg, via: string | null, stay: string) =>
  `${legText(leg)}${via ? dt().fromStop(via) : stay}`;

/**
 * "About 12 min walk from where you stay", or from the stop it is measured from when a booking
 * stands between (`via`, see legEnds).
 */
export const wayText = (leg: Leg, first: boolean, via: string | null): string =>
  legWithStart(leg, via, first ? dt().fromWhereYouStay : '');

/** What a suggested order says about a stop: "was 13:00 · about 40 min by transit from the stay". */
export function suggestedAbout(
  stop: NewTime & { travel?: Leg | null },
  first: boolean,
  via: string | null,
): string {
  const was = stopWas(stop);
  const way = stop.travel && legWithStart(stop.travel, via, first ? dt().fromStay : '');
  return [was, was && way ? lowerFirst(way) : way].filter(Boolean).join(' · ');
}

interface Fixed {
  start: string | null;
  end: string | null;
  detail: string | null;
}

/** "Car rental · Drive Example · Booked, time fixed"; only "Booked" when nobody knows its time. */
export const bookedLine = (b: Pick<Fixed, 'start' | 'detail'>): string =>
  [b.detail, b.start ? dt().bookedTimeFixed : dt().booked].filter(Boolean).join(' · ');

/** "20:00–22:30 · Booked, time fixed", for a booking the suggested order goes around. */
export const bookedAbout = (b: Fixed): string =>
  [b.start && b.end && timeRange(b.start, b.end), bookedLine(b)].filter(Boolean).join(' · ');

/** The day has a rental car, so some of it is driven on a trip that otherwise goes without one. */
export const drivesRental = (
  plan: { stops: readonly { travel?: Leg | null }[]; backToStay?: Leg | null },
  getAround: string,
): boolean =>
  getAround !== 'DRIVE' &&
  [...plan.stops.map((s) => s.travel), plan.backToStay].some((l) => l?.mode === 'DRIVE');

/** Problems a day's own travel rows don't already say: a long leg is the row above its stop. */
export const besidesTravel = <I extends { kind: string }>(issues: readonly I[]): I[] =>
  issues.filter((i) => i.kind !== 'LONG_TRAVEL');

/**
 * Why the day has no "Arrange this day" for an editor, or null when it has, or has one plan at
 * most, which has no order: places only help when two of its plans could move.
 */
export function whyNoArrange(stops: readonly Pick<PlannedStop, 'activity'>[]): string | null {
  if (stops.length < 2 || canArrange(stops)) return null;
  const free = stops.filter(({ activity }) => !activity.booking && !activity.partOfDay);
  return free.length >= 2 ? dt().needsPlaces : dt().cantArrange;
}

interface Issue {
  message: string;
  activityId?: string | null;
  blocking: boolean;
}

/**
 * The one thing the Day check says: the first problem, named by its plan, else advice (the weather's
 * first), and how many more there are. Advice only speaks when nothing is wrong, and quietly.
 */
export function dayCheckNote(
  stops: readonly { activity: { id: string; title: string } }[],
  issues: readonly Issue[],
  advice: Pick<WeatherAdvice, 'day' | 'condition'> | null | undefined,
) {
  const problems = issues.filter((i) => i.blocking);
  const bad = problems.length > 0;
  const weather = advice ? [{ message: advice.day, activityId: null }] : [];
  // other advice can wait until the problem is solved; the weather can't
  const shown = bad ? [...problems, ...weather] : [...weather, ...issues];
  const first = shown[0];
  return {
    bad,
    message: first?.message,
    /** What it says is about the weather. */
    weather: bad ? undefined : advice?.condition,
    // "No room left for it" says which plan it is about
    about:
      first?.activityId && stops.find((s) => s.activity.id === first.activityId)?.activity.title,
    more: shown.length > 1 ? messagesFor().itinerary.moreIssues(shown.length - 1) : null,
  };
}

interface BookingEntry {
  kind: string;
  time?: string | null;
  booking: { id: string; title: string; endLocal?: string | null };
  segment?: {
    id: string;
    fromCode?: string | null;
    toCode?: string | null;
    arriveLocal?: string | null;
  } | null;
}

/**
 * A booking no plan stands for, as a fixed point of the day: "LIS → TLV" for a leg, "Car pick-up"
 * or "Car return" over the rental it is about (`detail`).
 */
export function fixedBooking<E extends BookingEntry>(entry: E) {
  const { booking, segment: leg, kind, time } = entry;
  const car = kind === 'PICK_UP' || kind === 'DROP_OFF' ? BOOKING_END[kind].label : null;
  return {
    key: entryKey(entry),
    booking: booking as E['booking'],
    start: time ?? null,
    // a car's return is a moment, not a range from itself to itself
    end: kind === 'BOOKING' ? localTime(leg?.arriveLocal ?? booking.endLocal) : null,
    title: car ?? (leg?.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : booking.title),
    detail: car && booking.title,
  };
}

/** What the day plan's footnote is about: only what the day shows. */
export const planClaims = (plan: {
  stops: readonly (PlannedStop & { travel?: unknown })[];
  backToStay?: unknown;
}) => ({
  hasTravel: plan.stops.some((s) => s.travel) || !!plan.backToStay,
  hasTypical: plan.stops.some((s) => s.durationEstimated && s.activity.place),
});

/**
 * The day's bookings among its stops by time, so a clash names something listed: those before each
 * stop, and those after the last one, where the ones without a time are.
 */
export function bookingsAmong<B extends { start: string | null }>(
  stops: readonly { start: string }[],
  bookings: readonly B[],
): { before: B[][]; after: B[] } {
  const left = [...bookings].sort((x, y) => (x.start ?? '99').localeCompare(y.start ?? '99'));
  const before = stops.map((s) => {
    const later = left.findIndex((b) => !b.start || b.start > s.start);
    return left.splice(0, later < 0 ? left.length : later);
  });
  return { before, after: left };
}
