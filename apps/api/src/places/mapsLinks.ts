/**
 * Google Maps links people share: "https://maps.app.goo.gl/…" from the phone app, or the address of
 * a place's page. What place a link means is read from the link itself. Only Google's own link
 * shorteners are ever fetched, and never what they lead to.
 */

/** What a link says about its place. */
export interface LinkedPlace {
  /** What to search for: its name, often with the address. */
  query: string;
  near: { lat: number; lng: number } | null;
  /** Google's id for it, when the link gives one. */
  id: string | null;
}

const URLS = /https?:\/\/[^\s<>"'“”]+/gi;
const GOOGLE = /^(www\.|maps\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})$/;
/** Shortened links lead to one address, sometimes through a second short one. */
const MAX_HOPS = 3;

/** The web addresses in a text, without the punctuation after them. */
export const linksIn = (text: string): string[] => [
  ...new Set((text.match(URLS) ?? []).map((url) => url.replace(/[.,;:!?)\]}*]+$/, ''))),
];

export const withoutLinks = (text: string) => text.replace(URLS, ' ');

const parse = (url: string) => (URL.canParse(url) ? new URL(url) : null);

const isShort = ({ hostname, pathname }: URL) =>
  hostname === 'maps.app.goo.gl' || (hostname === 'goo.gl' && pathname.startsWith('/maps/'));

const isMaps = ({ hostname, pathname }: URL) =>
  GOOGLE.test(hostname) && (hostname.startsWith('maps.') || /^\/maps(\/|$)/.test(pathname));

export function isMapsLink(link: string): boolean {
  const url = parse(link);
  return !!url && (isShort(url) || isMaps(url));
}

function point(lat: string | undefined, lng: string | undefined): LinkedPlace['near'] {
  if (!lat || !lng) return null;
  const at = { lat: Number(lat), lng: Number(lng) };
  return Math.abs(at.lat) <= 90 && Math.abs(at.lng) <= 180 ? at : null;
}

const decoded = (part: string) => {
  try {
    return decodeURIComponent(part.replaceAll('+', ' ')).trim();
  } catch {
    return '';
  }
};

const COORDS = /^-?\d{1,3}(\.\d+)?,\s*-?\d{1,3}(\.\d+)?$/;

/** The place a full Google Maps address is about; null for a list, directions or just a map. */
export function placeInLink(link: string): LinkedPlace | null {
  const url = parse(link);
  if (!url || !isMaps(url)) return null;
  const [, name] = /\/maps\/(?:place|search)\/([^/@]+)/.exec(url.pathname) ?? [];
  const query = (
    name ? decoded(name) : (url.searchParams.get('q') ?? url.searchParams.get('query') ?? '').trim()
  ).slice(0, 200);
  // a dropped pin has no name to find a place by
  if (!query || COORDS.test(query)) return null;
  // the pin itself (!3d…!4d…) rather than the middle of the map (@…)
  const pin =
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(link) ??
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(link);
  return {
    query,
    near: point(pin?.[1], pin?.[2]),
    id: url.searchParams.get('query_place_id'),
  };
}

/** Where a shortened link leads, or the link itself; null when it leads out of Google Maps. */
async function fullLink(link: string, fetchImpl: typeof fetch): Promise<string | null> {
  let at = link;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const url = parse(at);
    if (!url) return null;
    if (isMaps(url)) return at;
    // Google may ask about cookies first, and says where it was going
    if (url.hostname === 'consent.google.com') {
      at = url.searchParams.get('continue') ?? '';
      continue;
    }
    if (!isShort(url) || hop === MAX_HOPS) return null;
    const res = await fetchImpl(`https://${url.hostname}${url.pathname}`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(5_000),
    });
    await res.body?.cancel();
    const next = res.headers.get('location');
    if (!next) return null;
    at = new URL(next, url).href;
  }
  return null;
}

/** The place a Google Maps link means, short or full; null when it can't be told. */
export async function readMapsLink(
  link: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LinkedPlace | null> {
  try {
    const full = await fullLink(link, fetchImpl);
    return full ? placeInLink(full) : null;
  } catch (err) {
    console.warn('Maps link failed:', err instanceof Error ? err.message : err);
    return null;
  }
}
