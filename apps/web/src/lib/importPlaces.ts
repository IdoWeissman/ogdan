import type { ImportedPlaceInput } from '../gql/graphql';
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
}

/** The API's limits (apps/api/src/places). */
export const MAX_PICTURE_BYTES = 5 * 1024 * 1024;
export const MAX_PLACES_TEXT = 20_000;

export const placesReadPath = (tripId: string) => `/api/trips/${tripId}/places/read`;

const LINK = /https?:\/\/\S+/gi;
const MAPS_LINK =
  /^https?:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|maps\.google\.[a-z.]+\/|(www\.)?google\.[a-z.]+\/maps(\/|\?|$))/i;
const POST_LINK = /^https?:\/\/([a-z\d-]+\.)*(tiktok|instagram|youtube|pinterest|reddit)\.com\//i;

/** Nothing but Google Maps links: reading them asks no AI, so it needs no press first. */
export function onlyMapsLinks(text: string): boolean {
  const links = text.match(LINK) ?? [];
  return (
    links.length > 0 && links.every((l) => MAPS_LINK.test(l)) && !text.replace(LINK, '').trim()
  );
}

/** Text shared to Ogdan is about places rather than a booking, as far as its links tell. */
export const looksLikePlaces = (text: string) =>
  (text.match(LINK) ?? []).some((l) => MAPS_LINK.test(l) || POST_LINK.test(l));

/** Where it is, in the source's words, or else as Google writes its address. */
export const placeArea = (p: FoundPlace) =>
  [p.area, p.city].filter(Boolean).join(', ') || p.match?.address || null;

/** What's shown of its match when Google knows it by another name. */
export function otherName(p: FoundPlace): string | null {
  const plain = (s: string) => s.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  return p.match && plain(p.match.name) !== plain(p.name) ? p.match.name : null;
}

export const toImported = (p: FoundPlace): ImportedPlaceInput => ({
  title: p.name,
  description: p.note,
  location: placeArea(p),
  googlePlaceId: p.match?.googlePlaceId ?? null,
});

/** What's wrong with a picture before it's sent, or null. */
export function pictureProblem(file: { type: string; size?: number | null }): string | null {
  const t = messagesFor().importPlaces;
  if (!/^image\/(png|jpe?g)$/i.test(file.type)) return t.picturesOnly;
  return (file.size ?? 0) > MAX_PICTURE_BYTES ? t.tooLarge : null;
}

/** Finds the places in a text, a picture or both. Throws what to tell the person. */
export async function readPlaces(
  tripId: string,
  { text, picture }: { text: string; picture: File | null },
): Promise<PlacesFound> {
  const t = messagesFor();
  const body = new FormData();
  body.append('text', text);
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
  return { places: json.places, more: !!json.more };
}
