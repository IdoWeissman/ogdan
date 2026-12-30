import { agendaStates, endsAt, type AgendaState, type PartOfDay } from './shared';

type Row = Parameters<typeof endsAt>[0] & {
  time?: string | null;
  activity?: { id: string; partOfDay?: PartOfDay | null } | null;
};

/**
 * Each row's state on its day. A day gone by is all done, plans without a time included (the web's
 * entryStates). Takes the whole day, so leaving a plan out of sight never changes another's state.
 */
export function dayStates(
  rows: readonly Row[],
  /** "YYYY-MM-DD" */
  date: string | undefined,
  today: string,
  /** "HH:MM" in the trip's zone. */
  now: string,
  outIds: ReadonlySet<string>,
): AgendaState[] {
  if (date && date < today) return rows.map(() => 'done');
  return agendaStates(
    rows.map((a) => ({ time: a.time, end: endsAt(a, date ?? ''), part: a.activity?.partOfDay })),
    date === today ? now : '',
    rows.map((a) => !!a.activity && outIds.has(a.activity.id)),
  );
}
