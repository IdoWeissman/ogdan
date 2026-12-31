import { messagesFor } from '../../lib/i18n/messages';
import type { Column } from './Board';
import { UNPLANNED } from './queries';

/** "Today · Tue, Dec 22", "Day 3 · Wed, Dec 23". */
export function dayTitle(c: Column): string {
  const t = messagesFor().itinerary;
  if (!c.day) return t.unplanned;
  return c.isToday ? t.form.today(c.sublabel) : `${c.label} · ${c.sublabel}`;
}

/** Days to choose from: the trip's days in order, then Unplanned. */
export const dayOptions = (columns: Column[]): { value: string; label: string }[] => [
  ...columns.filter((c) => c.day).map((c) => ({ value: c.id, label: dayTitle(c) })),
  { value: UNPLANNED, label: messagesFor().itinerary.form.noDay },
];

/**
 * Days to move a plan to: not its own, nor days that are over, unless they all are. The form's list
 * has them all, for a plan that was done on another day.
 */
export function moveOptions(columns: Column[], own: string) {
  const ahead = columns.filter((c) => c.day && !c.isPast);
  return dayOptions(ahead.length ? ahead : columns).filter((o) => o.value !== own);
}

/** Where a list of days to move to opens: at the first one that isn't over, other than its own. */
export const firstDayAhead = (columns: Column[], own: string): string | undefined =>
  columns.find((c) => c.day && !c.isPast && c.id !== own)?.id;
