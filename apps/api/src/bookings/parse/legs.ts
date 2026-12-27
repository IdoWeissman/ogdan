/** Checks the legs of a flight or train against the document they were read from. */
import {
  clockTimesIn,
  datesIn,
  plain,
  printsBareTime,
  statesDate,
  timesIn,
  type YearFits,
} from './stated.js';
import { stripForwardHeaders } from './text.js';
import type { SegmentDraft } from './types.js';

const DAY = 86_400_000;
const timeOf = (local: string) => (local.length > 10 ? local.slice(11, 16) : null);

/** Where each leg's number stands in the text, or null when one is missing or two are the same. */
function numberPlaces(q: string, legs: SegmentDraft[]) {
  const places = legs.map((s) => {
    const m = /^([a-z0-9]{2,3}?)\s?0*(\d{1,4})$/i.exec(s.number?.trim() ?? '');
    if (!m) return [];
    const re = new RegExp(`(?<![a-z0-9])${m[1]!.toLowerCase()}[\\s-]?0*${m[2]}(?!\\d)`, 'g');
    return [...q.matchAll(re)].map((x) => ({ start: x.index, end: x.index + x[0].length }));
  });
  const numbers = new Set(legs.map((s) => s.number?.replace(/\s/g, '').toUpperCase()));
  return places.every((p) => p.length) && numbers.size === legs.length ? places : null;
}

/**
 * With several legs in one document, does each have its own times and date? A confirmation puts them
 * after the flight number or before it, the same way for every leg. When either way gives every leg
 * something to compare, one of them must agree; a layout that gives neither can't be judged.
 */
function mixesLegsUp(text: string, legs: SegmentDraft[]): boolean {
  const q = plain(text);
  const places = numberPlaces(q, legs);
  if (!places) return false;
  const all = places.flat();
  /** The text around leg `i`'s number, up to the numbers of the others. */
  const around = (i: number, side: 'before' | 'after') =>
    places[i]!.map((p) => {
      const others = all.filter((o) => !places[i]!.includes(o));
      return side === 'after'
        ? [p.end, Math.min(q.length, ...others.map((o) => o.start).filter((x) => x >= p.end))]
        : [Math.max(0, ...others.map((o) => o.end).filter((x) => x <= p.start)), p.start];
    }) as [number, number][];
  const inside = (index: number, ranges: [number, number][]) =>
    ranges.some(([a, b]) => index >= a && index < b);

  const times = clockTimesIn(q);
  const dates = datesIn(q).filter((d) => !d.bookedOn);
  const timesFit = (side: 'before' | 'after') => {
    const fits = legs.map((s, i) => {
      const near = times.filter((t) => inside(t.index, around(i, side))).map((t) => t.time);
      if (new Set(near).size < 2) return null;
      return [s.departLocal, s.arriveLocal].every(
        (l) => !l || !timeOf(l) || near.includes(timeOf(l)!),
      );
    });
    return fits.includes(null) ? null : fits.every(Boolean);
  };
  const datesFit = (side: 'before' | 'after') => {
    const fits = legs.map((s, i) => {
      const near = dates.filter((d) => inside(d.index, around(i, side)));
      const at = side === 'after' ? near[0]?.index : near.at(-1)?.index;
      if (at === undefined) return null;
      const [, month, day] = s.departLocal.slice(0, 10).split('-').map(Number);
      return near.some((d) => d.index === at && d.day === day && d.month === month);
    });
    return fits.includes(null) ? null : fits.every(Boolean);
  };
  return [timesFit, datesFit].some((fit) => {
    const ways = [fit('after'), fit('before')].filter((w) => w !== null);
    return ways.length > 0 && !ways.includes(true);
  });
}

/** Do the legs have what the document says: their dates and times, each on the right leg? */
export function legsAgree(legs: SegmentDraft[], docText: string, yearFits: YearFits): boolean {
  const text = stripForwardHeaders(docText);
  const times = timesIn(text);
  const states = (time: string) => times.has(time) || printsBareTime(text, time);
  for (const s of legs) {
    const dep = timeOf(s.departLocal);
    const arr = s.arriveLocal ? timeOf(s.arriveLocal) : null;
    if (!dep || !states(dep) || (arr && !states(arr))) return false;
    if (!statesDate(text, s.departLocal, yearFits)) return false;
    // More times than departures: an arrival was there to read.
    if (!arr && times.size > legs.length) return false;
    if (s.arriveLocal && !arrivalDayFits(s, text, yearFits)) return false;
  }
  return legs.length < 2 || !mixesLegsUp(text, legs);
}

/** The arrival is on the departure's day, or on one the document gives ("+1", or its date). */
function arrivalDayFits(s: SegmentDraft, text: string, yearFits: YearFits) {
  const days =
    (Date.parse(s.arriveLocal!.slice(0, 10)) - Date.parse(s.departLocal.slice(0, 10))) / DAY;
  if (days === 0) return true;
  // Landing at an earlier hour than it left means the next day, whether or not it is written.
  if (days === 1 && s.arriveLocal!.slice(11) < s.departLocal.slice(11)) return true;
  if (days === 1 && /\+\s?1(?!\s?\d)(?![\s-]*\(?\d)|next day|למחרת/i.test(text)) return true;
  return statesDate(text, s.arriveLocal!, yearFits);
}
