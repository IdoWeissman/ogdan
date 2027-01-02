/** Backups (rules §2 · 03 Backups): what the website and the phone app share. Plain TypeScript. */

import { endsAt, toMinutes } from './bookings';
import type { Messages } from './i18n/messages';
import { isPartOfDay } from './partOfDay';

type BackupTexts = Messages['itinerary']['backups'];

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
  const all = new Map<
    string,
    { activity: P['backups'][number] & { backups: []; replacedBooking: null }; plan: P }
  >();
  for (const plan of plans)
    for (const b of plan.backups)
      all.set(b.id, {
        activity: {
          ...b,
          startTime: plan.startTime,
          partOfDay: plan.partOfDay,
          backups: [],
          replacedBooking: null,
        },
        plan,
      });
  return all;
}

/** What a plan of no set length is taken to last, as the server's day check does for most. */
const TYPICAL_MINUTES = 90;

interface Starts {
  type: string;
  startLocal?: string | null;
}

/** The hour a plan is at: its own, else its booking's. */
export const hourOf = (p: {
  startTime?: string | null;
  partOfDay?: string | null;
  booking?: { startLocal?: string | null } | null;
}): string | null =>
  p.startTime ?? (p.partOfDay ? null : p.booking?.startLocal?.slice(11, 16) || null);

/** The same as a time field has it: the hour, the part of the day, or empty for any time. */
export const slotOf = (p: Parameters<typeof hourOf>[0]): string => hourOf(p) ?? p.partOfDay ?? '';

/** What an add form says about when its plan is. */
export interface NewPlanTime {
  /** "HH:MM", a part of the day, or empty for any time. */
  when: string;
  minutes: number | null;
  /** The plan it was already chosen to be a backup of, which stays while they still meet. */
  chosen?: string | null;
}

/**
 * The plan a new one would be on at the same time as: their hours meet, or both are for the same
 * part of the day. The new one is offered as its backup, where it would otherwise compete with it.
 * One that can take another backup comes first; a full one is still worth naming.
 */
export const planAt = <
  P extends {
    id?: string;
    startTime?: string | null;
    partOfDay?: string | null;
    durationMinutes?: number | null;
    booking?: (NonNullable<Parameters<typeof endsAt>[0]['booking']> & Starts) | null;
    backups: readonly unknown[];
  },
>(
  plans: readonly P[],
  { when, minutes, chosen }: NewPlanTime,
  date: string,
): P | undefined => {
  if (!when) return undefined;
  const from = isPartOfDay(when) ? null : toMinutes(when);
  const meets = (p: P) => {
    if (from === null) return p.partOfDay === when;
    const time = hourOf(p);
    if (!time) return false;
    const start = toMinutes(time);
    const end = endsAt({ time, activity: p, booking: p.booking }, date);
    return (
      from < (end ? toMinutes(end) : start + TYPICAL_MINUTES) &&
      start < from + (minutes ?? TYPICAL_MINUTES)
    );
  };
  const on = plans.filter((p) => takesBackups(p) && meets(p));
  return (
    on.find((p) => chosen && p.id === chosen) ??
    on.find((p) => p.backups.length < MAX_BACKUPS) ??
    on[0]
  );
};

/** What the AI suggested, as the backup it becomes: why it fits stays as its notes. */
export const fromSuggestion = (s: Idea) => ({
  title: s.title,
  description: s.why,
  location: s.location,
  durationMinutes: s.durationMinutes,
  googlePlaceId: s.place?.googlePlaceId ?? null,
  openThen: s.place?.openThen ?? null,
});

/** What someone can ask the AI for, as the API names them, in the order they're offered. */
export const ACTIVITY_KINDS = [
  'FOOD',
  'CULTURE',
  'SHOWS',
  'NATURE',
  'SHOPPING',
  'ACTIVE',
  'RELAX',
  'KIDS',
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** What they feel like doing; nothing chosen and no note is anything that fits. */
export interface Wishes {
  kinds: ActivityKind[];
  note: string;
  /** All that's listed was asked for with rain expected, so it's under a roof. */
  indoors?: boolean;
}
export const NO_WISHES: Wishes = { kinds: [], note: '' };
/** As long a note as the API reads. */
export const WISH_NOTE_LENGTH = 200;

/** With a kind chosen, or taken back; they stay in the order they're offered. */
export const toggleKind = (wishes: Wishes, kind: ActivityKind): Wishes => ({
  ...wishes,
  kinds: ACTIVITY_KINDS.filter((k) => wishes.kinds.includes(k) !== (k === kind)),
});

/** What the AI suggested. */
export interface Idea {
  title: string;
  why: string;
  location?: string | null;
  durationMinutes?: number | null;
  /** False for an area with many of them, which nobody can check. */
  onePlace: boolean;
  /** Found on Google Maps, and not closed then; null when nobody checked. */
  place?: { googlePlaceId: string; openThen?: boolean | null; metresAway?: number | null } | null;
}

/** What Google Maps says about an idea for a plan at that hour. */
export function checkText(
  { onePlace, place }: Pick<Idea, 'onePlace' | 'place'>,
  hour: string | null,
  t: BackupTexts,
) {
  if (!place) return onePlace ? t.notChecked : t.area;
  return place.openThen ? t.openAt(hour) : t.hoursUnknown;
}

/** "about 6 km from the plan"; null when that isn't known. */
export function awayText({ place }: Pick<Idea, 'place'>, t: BackupTexts) {
  const metres = place?.metresAway;
  if (metres == null) return null;
  return metres < 950
    ? t.metresAway(Math.max(1, Math.round(metres / 100)) * 100)
    : t.kmAway(Math.round(metres / 1000));
}

/** What was asked for, in words; null for anything. */
export const wishesText = ({ kinds, note }: Wishes, t: BackupTexts) =>
  [...kinds.map((kind) => t.kinds[kind]), note.trim()].filter(Boolean).join(', ') || null;

/** Why asking gave nothing. Only an `error` may go away by asking the same again. */
export interface AskFailure {
  kind: 'error' | 'limit' | 'nothing';
  message: string;
  wanted: Wishes;
  /** Ideas were listed, and something else was asked for. */
  instead: boolean;
}

export const failureKind = (code: string | null, reason: string | null): AskFailure['kind'] =>
  code === 'RATE_LIMITED' ? 'limit' : reason === 'NOTHING_FITS' ? 'nothing' : 'error';

interface KeptIdeas {
  ideas: Idea[];
  chosen: ReadonlySet<string>;
  wishes: Wishes;
  /** Settles once a question still out is answered or has failed, for a list opened meanwhile. */
  asking?: Promise<void>;
  /** That question was for something else, so the ideas nobody ticked are on their way out. */
  replacing?: boolean;
  /** It failed while the list was closed, so nobody has read why. */
  failure?: AskFailure;
}

const ideasByPlan = new Map<string, KeptIdeas>();
/**
 * Ideas shown and not added yet, with the ones ticked, by plan and time. Closing the list keeps them,
 * and so does a reload, for a week: asking again would lose the choice and cost another question.
 */
export const keptIdeas: ReadonlyMap<string, KeptIdeas> = ideasByPlan;

/** How many plans' ideas outlive a reload: a phone's store takes little. */
const STORED_PLANS = 3;
const STORED_FOR = 7 * 24 * 60 * 60 * 1000;
type StoredIdeas = [key: string, at: number, ideas: Idea[], chosen: string[], wishes: Wishes];
/** When each plan's ideas were last touched. */
const touched = new Map<string, number>();
let store: (text: string) => void = () => undefined;
let stored = '[]';

const storeIdeas = () => {
  const rows = [...ideasByPlan]
    .filter(([, { ideas }]) => ideas.length)
    .map(([key, { ideas, chosen, wishes }]): StoredIdeas => [
      key,
      touched.get(key) ?? 0,
      ideas,
      [...chosen],
      wishes,
    ])
    .sort((a, b) => b[1] - a[1])
    .slice(0, STORED_PLANS);
  const text = JSON.stringify(rows);
  if (text === stored) return;
  stored = text;
  store(text);
};

export function keepIdeas(key: string, kept: KeptIdeas) {
  const was = ideasByPlan.get(key);
  if (was?.ideas !== kept.ideas || was.chosen !== kept.chosen) touched.set(key, Date.now());
  ideasByPlan.set(key, kept);
  storeIdeas();
}

export function dropIdeas(key: string) {
  ideasByPlan.delete(key);
  storeIdeas();
}

/** On sign-out: what someone asked for isn't the next one's to see. */
export function forgetIdeas() {
  ideasByPlan.clear();
  storeIdeas();
}

/** Another version may have kept them differently. */
const isStored = (row: unknown): row is StoredIdeas => {
  if (!Array.isArray(row)) return false;
  const [key, at, ideas, chosen, wishes] = row as Partial<StoredIdeas>;
  return (
    typeof key === 'string' &&
    typeof at === 'number' &&
    Array.isArray(ideas) &&
    ideas.every((s) => typeof s?.title === 'string' && typeof s.why === 'string') &&
    Array.isArray(chosen) &&
    Array.isArray(wishes?.kinds) &&
    typeof wishes.note === 'string'
  );
};

/** Where they're kept: `text` is what was there, `save` keeps what there is from now on. */
export function restoreIdeas(text: string | null, save: typeof store) {
  store = save;
  stored = text ?? '[]';
  try {
    for (const row of JSON.parse(text ?? '[]') as unknown[]) {
      if (!isStored(row)) continue;
      const [key, at, ideas, chosen, wishes] = row;
      // what was asked since comes first
      if (Date.now() - at > STORED_FOR || ideasByPlan.get(key)?.ideas.length) continue;
      touched.set(key, at);
      ideasByPlan.set(key, { ...ideasByPlan.get(key), ideas, chosen: new Set(chosen), wishes });
    }
  } catch {
    // cut off: there's nothing to go on with
  }
  storeIdeas();
}

/** The lists that are open, by the same key: an answer for a closed one is told in a toast. */
export const openIdeas = new Set<string>();

/** From this many on, the form says how many questions are left today. */
export const FEW_QUESTIONS = 3;

/**
 * Keeps an answer, also when the list was closed meanwhile; `instead` of the ideas nobody ticked when
 * something else was asked for. Null when the list was added before the answer came.
 */
export function keepAnswer(key: string, more: readonly Idea[], wishes: Wishes, instead: boolean) {
  const kept = keptIdeas.get(key);
  if (!kept) return null;
  const { chosen } = kept;
  const ideas = [...kept.ideas.filter((s) => !instead || chosen.has(s.title)), ...more];
  keepIdeas(key, { ideas, chosen, wishes });
  return ideas;
}

/** As the API takes them. */
export const wishesInput = ({ kinds, note }: Wishes) => ({ kinds, note: note.trim() || null });

/** With rain expected by now, ideas that don't know of it aren't what's asked for. */
export const sameWishes = (a: Wishes, b: Wishes) =>
  (!a.indoors || !!b.indoors) &&
  a.kinds.join() === b.kinds.join() &&
  a.note.trim() === b.note.trim();

/** The plan at its day and time: moved, its ideas no longer fit. */
export const ideasKey = (plan: { id: string } & Parameters<typeof slotOf>[0], day?: string) =>
  [plan.id, day, slotOf(plan)].join();

/** Opens an AI idea on Google Maps: the place it was found at, else a search for it. */
export const lookUpUrl = (
  { title, location, place }: Pick<Idea, 'title' | 'location' | 'place'>,
  destination: string,
) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({
    api: '1',
    query: [title, location, destination].filter(Boolean).join(', '),
    ...(place && { query_place_id: place.googlePlaceId }),
  })}`;
