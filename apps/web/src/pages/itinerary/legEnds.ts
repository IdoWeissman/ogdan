import type { RoutePlace } from '../../lib/dayRoute';

interface PlannedStop {
  start: string;
  end: string;
  travel?: unknown;
  activity: { title: string; place?: RoutePlace | null; partOfDay?: unknown };
}

/**
 * Where each stop's travel row starts, and where the way back to the stay does. The API sends only
 * how long a leg takes; this follows its rule (planning/plan.ts): from the stop before, or the stay
 * for the first, and from nowhere known after a stop without a place.
 * The planner doesn't go through bookings, so a leg with one in between isn't the way people go:
 * `crossed` says so per stop, and last for the way back. Its row then names the stop it is measured
 * from: `via` per stop and `lastVia` for the way back, null when it's the stay or the row above.
 */
export function legEnds(
  stops: readonly PlannedStop[],
  stay: RoutePlace | null,
  crossed: readonly boolean[] = [],
): {
  from: (RoutePlace | null)[];
  last: RoutePlace | null;
  via: (string | null)[];
  lastVia: string | null;
} {
  let at = stay;
  let before: string | null = null;
  const via: (string | null)[] = [];
  /** A booking stands between here and the last stop that counted. */
  let between = false;
  const from = stops.map((s, i) => {
    if (crossed[i]) {
      at = null;
      between = true;
    }
    const start = at;
    via.push(between ? before : null);
    // no room left in its part of the day: the plan goes on as if it weren't there
    const skipped = !!s.activity.partOfDay && !s.travel && s.start === s.end;
    if (!skipped) {
      at = s.activity.place ?? null;
      before = s.activity.title;
      between = false;
    }
    return start;
  });
  const end = crossed[stops.length];
  return { from, last: end ? null : at, via, lastVia: end || between ? before : null };
}
