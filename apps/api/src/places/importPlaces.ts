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
  /** `more`: it names more places than these. `missed`: why some of it wasn't read. */
  { places: FoundPlace[]; more: boolean; missed: Missed | null } | { failed: Missed };

/** The day's limit, a link Ogdan can't open, or an AI that is off or gave no answer. */
export type Missed = 'limit' | 'link' | 'off' | 'unanswered';

/** A link's search result this far from its pin (degrees, about 2 km) is another place. */
const FAR = 0.02;
/** Beside a link, this many words that aren't its place's name or address are "Check out…", no text to read. */
const WORDS_PER_LINK = 3;

/** As two people would write one name: "Café A Brasileira" and "cafe a brasileira". */
const plain = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const letters = (text: string) => (text.match(/[\p{L}\p{N}]/gu) ?? []).length;

/** One place found twice. Two branches of a chain share a name, but not Google's id. */
const same = (a: ReadPlaceMatch, b: ReadPlaceMatch) =>
  a.match && b.match
    ? a.match.googlePlaceId === b.match.googlePlaceId
    : plain(a.name) === plain(b.name);
type ReadPlaceMatch = Pick<FoundPlace, 'name' | 'match'>;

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
  const { near, id } = linked;
  const found = await search(places, linked.query, { language: opts.language, near });
  const match =
    found.find((p) => p.googlePlaceId === id) ??
    (near
      ? found.find((p) => Math.abs(p.lat - near.lat) < FAR && Math.abs(p.lng - near.lng) < FAR)
      : found[0]) ??
    null;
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
  /** `linksOnly`: nobody pressed anything yet, so the AI isn't asked whatever the text says. */
  source: { text: string; image: AiFile | null; linksOnly?: boolean },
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

  // "Pastéis de Belém https://maps.app.goo.gl/…": the link has said it all
  const text = withoutLinks(source.text);
  const said = new Set(
    linked.flatMap((p) => plain(`${p.name} ${p.match?.name} ${p.match?.address}`).split(' ')),
  );
  const besides = plain(text)
    .split(' ')
    .filter((word) => word && !said.has(word));
  const linksSayAll = linked.length > 0 && besides.length <= linked.length * WORDS_PER_LINK;
  const toRead = !source.linksOnly && (!!source.image || (letters(text) > 2 && !linksSayAll));
  const unopened = places ? links.length > linked.length : links.length > 0;
  if (!toRead && linked.length === 0) return { failed: 'link' };

  let read: ReadPlace[] = [];
  let more = links.filter(isMapsLink).length > MAX_PLACES;
  let missed: Missed | null = unopened && !more ? 'link' : null;
  if (toRead) {
    const failed = !ai ? 'off' : !(await mayAsk(ai)) ? 'limit' : null;
    const answer = failed ? null : await readPlaces(ai!, source, trip.destination);
    // what the links said still counts
    if (!answer) missed = failed ?? 'unanswered';
    read = answer?.places ?? [];
    more ||= !!answer?.more;
    if (missed && linked.length + read.length === 0) return { failed: missed };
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

  const found = [...linked, ...looked].filter(
    (p, i, all) => !all.slice(0, i).some((before) => same(before, p)),
  );
  // Google has just said where they are; keeping that saves asking it again for each one added.
  if (places)
    await Promise.all(
      found.map((p) =>
        p.match ? ensurePlace(db, places, p.match.googlePlaceId, p.match).catch(() => null) : null,
      ),
    );
  const has = await onTrip(db, trip.id);
  return { places: found.map((p) => ({ ...p, onTrip: has(p) })), more, missed };
}
