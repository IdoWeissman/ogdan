import type { RoutePlace } from '../../lib/dayRoute';

interface PlannedStop {
  start: string;
  end: string;
  travel?: unknown;
  activity: { place?: RoutePlace | null; partOfDay?: unknown };
}

/**
 * Where each stop's travel row starts, and where the way back to the stay does. The API sends only
 * how long a leg takes; this follows its rule (planning/plan.ts): from the stop before, or the stay
 * for the first, and from nowhere known after a stop without a place.
 * The planner doesn't go through bookings, so a leg with one in between isn't the way people go:
 * `crossed` says so per stop, and last for the way back.
 */
export function legEnds(
  stops: readonly PlannedStop[],
  stay: RoutePlace | null,
  crossed: readonly boolean[] = [],
): { from: (RoutePlace | null)[]; last: RoutePlace | null } {
  let at = stay;
  const from = stops.map((s, i) => {
    if (crossed[i]) at = null;
    const before = at;
    // no room left in its part of the day: the plan goes on as if it weren't there
    const skipped = !!s.activity.partOfDay && !s.travel && s.start === s.end;
    if (!skipped) at = s.activity.place ?? null;
    return before;
  });
  return { from, last: crossed[stops.length] ? null : at };
}
