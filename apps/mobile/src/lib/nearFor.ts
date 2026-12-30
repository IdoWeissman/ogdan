import { firstFreeSlot, localTime, nextFreeTime, type Fitting } from './shared';

interface FreeDay {
  id: string;
  date: string;
  activities: readonly { startTime?: string | null; durationMinutes?: number | null }[];
  bookingEntries: readonly { time?: string | null }[];
}

/**
 * Where a day's time list opens: after its last timed thing, or from now on today; with `fitting`,
 * at the first time with room for that plan.
 */
export function nearFor({
  days,
  open,
  today,
  now,
}: {
  days: readonly FreeDay[];
  /** The day on screen also knows when its bookings end. */
  open: {
    dayId: string | undefined;
    agenda: readonly {
      kind: string;
      time?: string | null;
      booking?: { endLocal?: string | null } | null;
    }[];
  };
  today: string;
  /** "HH:MM" in the trip's zone. */
  now: string;
}) {
  return (id: string, fitting?: Fitting): string => {
    const d = days.find((x) => x.id === id);
    const date = d?.date.slice(0, 10);
    const timed = (d?.activities ?? []).map((a) => ({
      start: a.startTime,
      minutes: a.durationMinutes,
    }));
    const booked =
      id === open.dayId
        ? open.agenda.flatMap((a) =>
            a.kind === 'BOOKING' && a.booking
              ? [
                  {
                    start: a.time,
                    end:
                      a.booking.endLocal?.slice(0, 10) === date
                        ? localTime(a.booking.endLocal)
                        : null,
                  },
                ]
              : [],
          )
        : (d?.bookingEntries ?? []).map((e) => ({ start: e.time }));
    const all = [...timed, ...booked];
    const from = date === today ? now : null;
    return (fitting && firstFreeSlot(all, fitting, from)) ?? nextFreeTime(all, from);
  };
}
