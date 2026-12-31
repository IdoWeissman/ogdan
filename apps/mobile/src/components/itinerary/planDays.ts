import { messagesFor } from '../../../../web/src/lib/i18n/messages';
import { formatDay } from '../../lib/format';
import type { PickerOption } from '../../lib/pickers';

/** The value a day picker uses for a plan without a day. */
export const UNPLANNED = 'unplanned';

export interface PlanDay {
  id: string;
  date: string;
  position: number;
}

/** "Today · Tue, Dec 22", "Day 4 · Wed, Dec 23". */
export function dayTitle(d: PlanDay, today: string): string {
  const it = messagesFor().itinerary;
  return d.date.slice(0, 10) === today
    ? it.form.today(formatDay(d.date))
    : it.app.dayLabel(d.position + 1, formatDay(d.date));
}

/** Days to choose from, as on the web: the trip's days in order, then Unplanned. */
export const dayOptions = (days: PlanDay[], today: string): PickerOption[] => [
  ...days.map((d) => ({ value: d.id, label: dayTitle(d, today) })),
  { value: UNPLANNED, label: messagesFor().itinerary.form.noDay },
];

/**
 * Days to move a plan to: not its own, nor days that are over, unless they all are, nor today once
 * the plan's hour has passed (`passed`). The form's list has them all, for a plan that was done on
 * another day.
 */
export function moveOptions(
  days: PlanDay[],
  today: string,
  own: string,
  passed = false,
): PickerOption[] {
  const ahead = days.filter((d) => d.date.slice(0, 10) >= today);
  return dayOptions(
    ahead.length ? ahead.filter((d) => !(passed && d.date.slice(0, 10) === today)) : days,
    today,
  ).filter((o) => o.value !== own);
}

/** Where that list opens: at the first day ahead. */
export const firstDayAhead = (days: PlanDay[], today: string, own: string, passed = false) =>
  days.find((d) => {
    const date = d.date.slice(0, 10);
    return (passed ? date > today : date >= today) && d.id !== own;
  })?.id;
