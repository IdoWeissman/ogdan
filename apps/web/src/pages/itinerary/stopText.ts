import { messagesFor } from '../../lib/i18n/messages';
import { PART_OF_DAY, partLabel, type PartOfDay } from '../../lib/partOfDay';
import { durationText, timeRange } from './planText';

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
    ? t.bookedFixed
    : !activity.partOfDay && !activity.startTime
      ? t.anyTime
      : '';
  return `${length}${fixed}`;
}

/** What a stop's button says it's for. */
export function stopEdit(s: PlannedStop, blocked: boolean): string {
  const t = dt();
  if (s.activity.partOfDay && blocked) return t.changeTime;
  return s.durationEstimated && !s.activity.place ? t.setLength : t.edit;
}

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
