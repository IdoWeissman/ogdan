/** Backups (rules §2 · 03 Backups): what the website and the phone app share. Plain TypeScript. */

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
