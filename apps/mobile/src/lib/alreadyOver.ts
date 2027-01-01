import { isOver, type PlanTime } from './shared';

export type SavedPlan = { dayId: string; durationMinutes: number | null } & PlanTime;

/** Saved on today at a time that has passed: Itinerary folds it into "done earlier". */
export const alreadyOver = (
  saved: SavedPlan,
  days: readonly { id: string; date: string }[],
  today: string,
  now: string,
) => days.find((d) => d.id === saved.dayId)?.date.slice(0, 10) === today && isOver(saved, now);
