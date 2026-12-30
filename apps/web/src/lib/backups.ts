/** Backups (rules §2 · 03 Backups): what the website and the phone app share. Plain TypeScript. */

import { endsAt, toMinutes } from './bookings';
import { isPartOfDay } from './partOfDay';

/** As many as the API keeps for one plan. */
export const MAX_BACKUPS = 5;

/** A plan that stands for a stay has none: everyone sleeps there. */
export const takesBackups = (plan: { booking?: { type: string } | null }) =>
  plan.booking?.type !== 'STAY';

interface Timed {
  id: string;
  startTime?: string | null;
  partOfDay?: unknown;
}

/** Each backup by its id, as it would be done (at its plan's time), and the plan it's for. */
export function backupsById<P extends Timed & { backups: Timed[] }>(plans: Iterable<P>) {
  const all = new Map<string, { activity: P['backups'][number] & { backups: [] }; plan: P }>();
  for (const plan of plans)
    for (const b of plan.backups)
      all.set(b.id, {
        activity: { ...b, startTime: plan.startTime, partOfDay: plan.partOfDay, backups: [] },
        plan,
      });
  return all;
}

/** What a plan of no set length is taken to last, as the server's day check does for most. */
const TYPICAL_MINUTES = 90;

/**
 * The plan a new one would be on at the same time as: their hours meet, or both are for the same
 * part of the day. The new one is offered as its backup, where it would otherwise compete with it.
 * One that can take another backup comes first; a full one is still worth naming.
 */
export const planAt = <
  P extends {
    startTime?: string | null;
    partOfDay?: string | null;
    durationMinutes?: number | null;
    booking?: (NonNullable<Parameters<typeof endsAt>[0]['booking']> & { type: string }) | null;
    backups: readonly unknown[];
  },
>(
  plans: readonly P[],
  /** `when`: "HH:MM", a part of the day, or empty for any time. */
  { when, minutes }: { when: string; minutes: number | null },
  date: string,
): P | undefined => {
  if (!when) return undefined;
  const from = isPartOfDay(when) ? null : toMinutes(when);
  const meets = (p: P) => {
    if (from === null) return p.partOfDay === when;
    if (!p.startTime) return false;
    const start = toMinutes(p.startTime);
    const end = endsAt({ time: p.startTime, activity: p, booking: p.booking }, date);
    return (
      from < (end ? toMinutes(end) : start + TYPICAL_MINUTES) &&
      start < from + (minutes ?? TYPICAL_MINUTES)
    );
  };
  const on = plans.filter((p) => takesBackups(p) && meets(p));
  return on.find((p) => p.backups.length < MAX_BACKUPS) ?? on[0];
};
