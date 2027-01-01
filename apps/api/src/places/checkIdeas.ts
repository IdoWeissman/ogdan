/**
 * Checks places an AI named against Google Maps: that each exists, hasn't closed down, is open at
 * the hour and isn't far away. What fails is left out; what couldn't be checked is kept without a
 * place, so people can tell the two apart.
 */
import { normalize } from '../itinerary/match.js';
import { closedReason } from '../planning/plan.js';
import { metresBetween, type Point } from '../planning/travel.js';
import type { FoundPlace, PlacesClient } from './google.js';

export interface NamedIdea {
  /** The one place it's at, as on the map; null for a kind of activity ("pastry shops"). */
  place: string | null;
  location: string | null;
  durationMinutes: number | null;
}

export interface CheckedPlace {
  googlePlaceId: string;
  /** Null when its hours or the day aren't known. */
  openThen: boolean | null;
  /** From the plan, in a straight line; null when it isn't known where that is. */
  metresAway: number | null;
}

export interface Visit {
  destination: string;
  /** "YYYY-MM-DD", or null for a plan without a day. */
  date: string | null;
  /** When it can start, in minutes of the day: an exact time is both. */
  starts: { from: number; to: number };
  minutes: number | null;
  /** Where the plan is, when that's known. */
  plan: Point | null;
  /** The plan, and where the group is before and after it. Empty when that isn't known. */
  near: Point[];
  /** Google ids of what's on the trip already. */
  taken: string[];
}

/** Further than this from all of `near`, it doesn't fit in the plan's time. */
const FAR_METRES = 10_000;
const TYPICAL_MINUTES = 90;

/** Words that don't say which place it is. */
const COMMON = new Set(
  (
    'the a an and of at in on by for to de da do das dos del della di la le les el los las du des der die das ' +
    'museum museu musee museo gallery cafe coffee restaurant bar pub park garden jardim market mercado shop ' +
    'store center centre house theatre theater cinema church hotel tower palace castle national city old'
  ).split(' '),
);

const wordsOf = (text: string) => normalize(text).split(' ').filter(Boolean);

/**
 * Google answers a name it doesn't know with something similar nearby, so at least half of the words
 * that tell which one it is must be there: not "museum" or "of", nor the city's name unless there's
 * nothing else. A name can have another one in brackets, and either will do.
 */
export function sameName(asked: string, found: string, destination: string): boolean {
  const city = new Set(wordsOf(destination));
  const has = new Set(wordsOf(found));
  return asked
    .split(/[()]/)
    .map(wordsOf)
    .filter((words) => words.length > 0)
    .some((words) => {
      const telling = words.filter((w) => !COMMON.has(w) && !city.has(w));
      return telling.length
        ? telling.filter((w) => has.has(w)).length * 2 >= telling.length
        : words.every((w) => has.has(w));
    });
}

function openThen(place: FoundPlace, visit: Visit, minutes: number | null): boolean | null {
  if (!visit.date || !place.periods.length) return null;
  const weekday = new Date(`${visit.date}T00:00:00Z`).getUTCDay();
  const stay = Math.min(minutes ?? TYPICAL_MINUTES, visit.minutes ?? TYPICAL_MINUTES);
  for (let start = visit.starts.from; start <= visit.starts.to; start += 30)
    if (closedReason(place.periods, weekday, start, start + stay) === null) return true;
  return false;
}

/** The place, 'out' when it can't be done then, or null when Google couldn't be asked. */
async function check(
  places: PlacesClient,
  idea: NamedIdea & { place: string },
  visit: Visit,
): Promise<CheckedPlace | 'out' | null> {
  try {
    const query = [idea.place, idea.location, visit.destination].filter(Boolean).join(', ');
    const found = (await places.find(query, visit.near[0])).find((p) =>
      sameName(idea.place, p.name, visit.destination),
    );
    if (!found || found.closedDown || visit.taken.includes(found.googlePlaceId)) return 'out';
    if (visit.near.length && visit.near.every((p) => metresBetween(p, found) > FAR_METRES))
      return 'out';
    const open = openThen(found, visit, idea.durationMinutes);
    if (open === false) return 'out';
    return {
      googlePlaceId: found.googlePlaceId,
      openThen: open,
      metresAway: visit.plan && Math.round(metresBetween(visit.plan, found)),
    };
  } catch (err) {
    console.warn('Suggested place check failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** `place` is null for one that couldn't be checked, or that isn't at one place. */
type CheckedIdea<T> = Omit<T, 'place'> & { onePlace: boolean; place: CheckedPlace | null };

/**
 * The first `most` ideas that can be done then, in their order. Later ones are only looked up, as
 * that's paid for, when earlier ones fall out; `allow` counts them first, and when it says no they
 * are kept unchecked.
 */
export async function checkIdeas<T extends NamedIdea>(
  ideas: T[],
  visit: Visit,
  {
    places,
    allow,
    most,
  }: { places: PlacesClient | null; allow: (n: number) => Promise<boolean>; most: number },
): Promise<CheckedIdea<T>[]> {
  const kept: CheckedIdea<T>[] = [];
  const seen = new Set<string>();
  let rest = ideas;
  while (rest.length && kept.length < most) {
    const next = rest.slice(0, most - kept.length);
    rest = rest.slice(next.length);
    const named = next.filter((idea) => idea.place).length;
    const client = named && places && (await allow(named).catch(() => false)) ? places : null;
    const checked = await Promise.all(
      next.map(async (idea) => {
        const { place } = idea;
        return {
          idea,
          at: client && place ? await check(client, { ...idea, place }, visit) : null,
        };
      }),
    );
    for (const { idea, at } of checked) {
      if (at === 'out' || (at && seen.has(at.googlePlaceId))) continue;
      if (at) seen.add(at.googlePlaceId);
      kept.push({ ...idea, onePlace: !!idea.place, place: at });
    }
  }
  return kept;
}
