import type { ImportedPlaceInput } from '../gql/graphql';
import { isolated } from './format';
import { getLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';

/** A place found in what someone shared (POST /api/trips/:tripId/places/read). Nothing is saved yet. */
export interface FoundPlace {
  name: string;
  area: string | null;
  /** Its town, when that isn't the trip's destination. */
  city: string | null;
  /** What the source says about it. */
  note: string | null;
  match: {
    googlePlaceId: string;
    name: string;
    address: string | null;
    kind: string | null;
    lat: number;
    lng: number;
  } | null;
  onTrip: boolean;
}

export interface PlacesFound {
  places: FoundPlace[];
  /** The source names more than these. */
  more: boolean;
  /** Why some of the source wasn't read. */
  missed: 'limit' | 'link' | 'off' | 'unanswered' | null;
}

/** The API's limits (apps/api/src/places). */
export const MAX_PICTURE_BYTES = 5 * 1024 * 1024;
export const MAX_PLACES_TEXT = 20_000;

export const placesReadPath = (tripId: string) => `/api/trips/${tripId}/places/read`;

/** As the API finds them (apps/api/src/places/mapsLinks.ts). */
const LINK = /https?:\/\/[^\s<>"'“”]+/gi;
const MAPS_LINK =
  /^https?:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|maps\.google\.[a-z.]+\/|(www\.)?google\.[a-z.]+\/maps(\/|\?|$))/i;
const POST_LINK =
  /^https?:\/\/([a-z\d-]+\.)*(tiktok\.com|instagram\.com|youtube\.com|youtu\.be|pinterest\.com|pin\.it|reddit\.com)\//i;

/** Nothing but Google Maps links: reading them asks no AI, so it needs no press first. */
export function onlyMapsLinks(text: string): boolean {
  const links = text.match(LINK) ?? [];
  return (
    links.length > 0 && links.every((l) => MAPS_LINK.test(l)) && !text.replace(LINK, '').trim()
  );
}

/**
 * Text shared to Ogdan is about places rather than a booking, as far as its links tell. A long one
 * with a Google Maps link is more likely a confirmation with directions.
 */
export const looksLikePlaces = (text: string) =>
  (text.match(LINK) ?? []).some(
    (l) => POST_LINK.test(l) || (MAPS_LINK.test(l) && text.length <= 300),
  );

/** Where it is, in the source's words. */
export const placeArea = (p: FoundPlace) => [p.area, p.city].filter(Boolean).join(', ') || null;

/** It on Google Maps, to check that it's the right one. */
export const googleUrl = ({ googlePlaceId, name }: NonNullable<FoundPlace['match']>) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({
    api: '1',
    query: name,
    query_place_id: googlePlaceId,
  })}`;

/** The add button: how many, and where they'll go. */
export function addLabel(
  n: number,
  as: 'ideas' | 'plans',
  day: { position: number; date: string } | undefined,
  today: string,
): string {
  const t = messagesFor().importPlaces;
  if (!n) return t.addNone;
  if (as === 'ideas') return t.addAsIdeas(n);
  if (!day) return t.addUnplanned(n);
  return day.date.slice(0, 10) === today ? t.addToday(n) : t.addToDay(n, day.position + 1);
}

/** Undo of adding several: takes back what it can, and gives the first reason something stayed. */
export async function takeBackAll(
  ids: string[],
  remove: (activityId: string) => Promise<unknown>,
): Promise<unknown> {
  let failed: unknown = null;
  for (const id of ids) await remove(id).catch((err: unknown) => (failed ??= err));
  return failed;
}

/**
 * What Google has for it, to check it by: its name there when that's another one, and its address
 * (or else its name).
 */
export function onGoogle({ name, match }: FoundPlace): {
  called: string | null;
  at: string | null;
} {
  if (!match) return { called: null, at: null };
  const plain = (s: string) =>
    s
      .normalize('NFKD')
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '');
  const called = plain(match.name) !== plain(name) ? isolated(match.name) : null;
  const at = match.address ?? (called ? null : match.name);
  return { called, at: at && isolated(at) };
}

/** Up to these, each can be ticked on its own: no Clear all. */
const FEW = 3;
export const isMany = (places: FoundPlace[]) => places.length > FEW;

/** What starts ticked: the places that aren't on the trip yet. */
export const fresh = (places: FoundPlace[]) =>
  new Set(places.flatMap((p, i) => (p.onTrip ? [] : i)));

/** Select all: those, or every one when they're all on the trip. */
export const selectAll = (places: FoundPlace[]) => {
  const some = fresh(places);
  return some.size ? some : new Set(places.keys());
};

/** One more in the set, or one fewer. */
export function toggled(set: ReadonlySet<number>, i: number): ReadonlySet<number> {
  const next = new Set(set);
  if (!next.delete(i)) next.add(i);
  return next;
}

/** Over the list: how many are chosen, or what to do. */
export function chosenLine(places: FoundPlace[], chosen: number): string {
  const t = messagesFor().importPlaces;
  if (isMany(places)) return t.chosen(chosen, places.length);
  return places.every((p) => p.onTrip) ? t.allOnTrip(places.length) : t.choose;
}

/** What of the source isn't in the list. */
export function missedLine(found: PlacesFound | null): string {
  const t = messagesFor().importPlaces;
  return [found?.missed && t.missed[found.missed], found?.more && t.more].filter(Boolean).join(' ');
}

/** Once they're added: how many, where, and how many went without the pin they had (`pins`). */
export function addedLine(
  added: { place?: unknown }[],
  pins: number,
  as: 'ideas' | 'plans',
  where: string,
): string {
  const t = messagesFor().importPlaces;
  const lost = pins - added.filter((a) => a.place).length;
  const line = as === 'ideas' ? t.addedIdeas(added.length) : t.addedPlans(added.length, where);
  return lost > 0 ? `${line} ${t.unpinned(lost)}` : line;
}

export const toImported = (p: FoundPlace): ImportedPlaceInput => ({
  title: p.name,
  description: p.note,
  location: placeArea(p) ?? p.match?.address ?? null,
  googlePlaceId: p.match?.googlePlaceId ?? null,
});

/** What's wrong with a picture before it's sent, or null. */
export function pictureProblem(file: { type: string; size?: number | null }): string | null {
  const t = messagesFor().importPlaces;
  if (!/^image\/(png|jpe?g)$/i.test(file.type)) return t.picturesOnly;
  return (file.size ?? 0) > MAX_PICTURE_BYTES ? t.tooLarge : null;
}

/** Fields for a read. Without a press, `linksOnly` keeps the AI out of it. */
export const readFields = (text: string, pressed: boolean): Record<string, string> => ({
  text,
  ...(!pressed && { linksOnly: '1' }),
});

/** Finds the places in a text, a picture or both. Throws what to tell the person. */
export async function readPlaces(
  tripId: string,
  { text, picture, pressed }: { text: string; picture: File | null; pressed: boolean },
): Promise<PlacesFound> {
  const t = messagesFor();
  const body = new FormData();
  for (const [name, value] of Object.entries(readFields(text, pressed))) body.append(name, value);
  if (picture) body.append('file', picture);
  let res: Response;
  try {
    res = await fetch(placesReadPath(tripId), {
      method: 'POST',
      body,
      credentials: 'include',
      headers: { 'accept-language': getLocale() },
    });
  } catch {
    throw new Error(t.common.unreachable);
  }
  const json = (await res.json().catch(() => ({}))) as Partial<PlacesFound> & { error?: string };
  if (!res.ok || !json.places) throw new Error(json.error ?? t.importPlaces.readFailed);
  return { places: json.places, more: !!json.more, missed: json.missed ?? null };
}
