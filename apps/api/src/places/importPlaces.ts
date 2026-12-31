/**
 * Import places from anywhere (GLOSSARY: Imported place): what someone copied, shared or took a
 * screenshot of becomes a list of places, each looked up on Google Maps. A Google Maps link says
 * its place by itself; the AI reads the rest.
 */
import type { Db } from '../db.js';
import { mayAsk, type AiConfig, type AiFile } from '../lib/claudeJson.js';
import type { PlacesClient, PlaceSuggestion } from './google.js';
import { isMapsLink, linksIn, readMapsLink, withoutLinks } from './mapsLinks.js';
import { MAX_PLACES, readPlaces, type ReadPlace } from './readPlaces.js';
import { ensurePlace } from './service.js';

export interface FoundPlace extends ReadPlace {
  /** The place on Google Maps, or null when it wasn't found there. */
  match: PlaceSuggestion | null;
  /** The trip has it already: planned, an open idea, a backup or a booking. */
  onTrip: boolean;
}

export type ImportResult =
  | { places: FoundPlace[]; more: boolean }
  /** Why there's nothing: the day's limit, only links Ogdan can't open, the AI is off or gave no answer. */
  | { failed: 'limit' | 'link' | 'off' | 'unanswered' };

/** A link's search result this far from its pin (degrees, about 2 km) is another place. */
const FAR = 0.02;
/** With links, this many letters for each are its name and address, not a text to read. */
const WORDS_PER_LINK = 200;

/** As two people would write one name: "Café A Brasileira" and "cafe a brasileira". */
const plain = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const letters = (text: string) => (text.match(/[\p{L}\p{N}]/gu) ?? []).length;

async function search(
  places: PlacesClient,
  query: string,
  opts: Parameters<PlacesClient['search']>[1],
): Promise<PlaceSuggestion[]> {
  try {
    return await places.search(query, opts);
  } catch (err) {
    console.warn('Place search failed:', err instanceof Error ? err.message : err);
    return [];
  }
}

async function placeOfLink(
  link: string,
  places: PlacesClient,
  opts: { language: string; fetch?: typeof fetch },
): Promise<Omit<FoundPlace, 'onTrip'> | null> {
  const linked = await readMapsLink(link, opts.fetch);
  if (!linked) return null;
  const { near } = linked;
  const found = await search(places, linked.query, { language: opts.language, near });
  const match =
    (near
      ? found.find((p) => Math.abs(p.lat - near.lat) < FAR && Math.abs(p.lng - near.lng) < FAR)
      : found[0]) ?? null;
  return {
    name: match?.name ?? linked.query.slice(0, 120),
    area: null,
    city: null,
    note: null,
    match,
  };
}

/** What the trip has already, by Google's id and by name. */
async function onTrip(db: Db, tripId: string) {
  const place = { select: { googlePlaceId: true } };
  const [activities, bookings] = await Promise.all([
    db.activity.findMany({
      where: { tripId, status: { in: ['PROPOSED', 'SCHEDULED', 'BACKUP'] } },
      select: { title: true, place },
    }),
    db.booking.findMany({
      where: { tripId, status: { not: 'CANCELLED' } },
      select: { title: true, place },
    }),
  ]);
  const all = [...activities, ...bookings];
  const ids = new Set(all.flatMap((x) => x.place?.googlePlaceId ?? []));
  const names = new Set(all.map((x) => plain(x.title)));
  return ({ name, match }: Omit<FoundPlace, 'onTrip'>) =>
    names.has(plain(name)) || (!!match && ids.has(match.googlePlaceId));
}

export async function importPlaces(
  source: { text: string; image: AiFile | null },
  trip: { id: string; destination: string },
  deps: {
    db: Db;
    ai: AiConfig | null;
    places: PlacesClient | null;
    language: string;
    fetch?: typeof fetch;
  },
): Promise<ImportResult> {
  const { places, ai, db } = deps;
  const links = linksIn(source.text);
  const maps = places ? links.filter(isMapsLink).slice(0, MAX_PLACES) : [];
  const linked = (await Promise.all(maps.map((link) => placeOfLink(link, places!, deps)))).filter(
    (p) => p !== null,
  );

  const words = letters(withoutLinks(source.text));
  // "Pastéis de Belém https://maps.app.goo.gl/…": the link has said it all
  const linksSayAll =
    linked.length > 0 && linked.length === maps.length && words <= maps.length * WORDS_PER_LINK;
  const toRead = !!source.image || (words > 2 && !linksSayAll);
  if (!toRead && linked.length === 0) return { failed: 'link' };

  let read: ReadPlace[] = [];
  let more = links.filter(isMapsLink).length > MAX_PLACES;
  if (toRead) {
    const failed = !ai ? 'off' : !(await mayAsk(ai)) ? 'limit' : null;
    const answer = failed ? null : await readPlaces(ai!, source, trip.destination);
    // what the links said still counts
    if (!answer && linked.length === 0) return { failed: failed ?? 'unanswered' };
    read = answer?.places ?? [];
    more ||= !answer || answer.more;
  }

  const looked = await Promise.all(
    read.slice(0, MAX_PLACES - linked.length).map(async (p) => ({
      ...p,
      match: places
        ? ((
            await search(
              places,
              [p.name, p.area, p.city ?? trip.destination].filter(Boolean).join(', '),
              {
                language: deps.language,
              },
            )
          )[0] ?? null)
        : null,
    })),
  );
  more ||= read.length > MAX_PLACES - linked.length;

  const seen = new Set<string>();
  const found = [...linked, ...looked].filter((p) => {
    const keys = [plain(p.name), p.match?.googlePlaceId].filter((k) => k !== undefined);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
  // Google has just said where they are; keeping that saves asking it again for each one added.
  if (places)
    await Promise.all(
      found.map((p) =>
        p.match ? ensurePlace(db, places, p.match.googlePlaceId, p.match).catch(() => null) : null,
      ),
    );
  const has = await onTrip(db, trip.id);
  return { places: found.map((p) => ({ ...p, onTrip: has(p) })), more };
}
