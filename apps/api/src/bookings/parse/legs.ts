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

/** Where the number of leg `leg` stands in the text. */
interface Place {
  leg: number;
  start: number;
  end: number;
}

/** Where each leg's number stands in the text, or null when one is missing or two are the same. */
function numberPlaces(q: string, legs: SegmentDraft[]): Place[][] | null {
  const places = legs.map((s, leg) => {
    const m = /^([a-z0-9]{2,3}?)\s?0*(\d{1,4})$/i.exec(s.number?.trim() ?? '');
    if (!m) return [];
    const re = new RegExp(`(?<![a-z0-9])${m[1]!.toLowerCase()}[\\s-]?0*${m[2]}(?!\\d)`, 'g');
    return [...q.matchAll(re)].map((x) => ({ leg, start: x.index, end: x.index + x[0].length }));
  });
  const numbers = new Set(legs.map((s) => s.number?.replace(/\s/g, '').toUpperCase()));
  return places.every((p) => p.length) && numbers.size === legs.length ? places : null;
}

/** Times of the airport's or the ticket's, not of the flight: "Check-in closes 07:30". */
const OTHER_TIME =
  /(?:check[\s-]?in|boarding|bag drop|be at|closes|opens|issued|printed|booked|הונפק|עלייה למטוס|צ['’׳]?ק[\s-]?אין)(?:(?!depart|arriv|המראה|נחיתה|\d[:.]\d|(?<![a-z])[a-z]{2}\s?\d{2,4}\b)[^.]){0,30}$/;

/** The clock times that can be a leg's own. */
const legTimes = (q: string) =>
  clockTimesIn(q).filter((t) => !OTHER_TIME.test(q.slice(Math.max(0, t.index - 45), t.index)));

/**
 * With several legs in one document, does each have its own times and date? A confirmation puts them
 * after the flight number or before it, the same way for every leg, or the departure before it and
 * the arrival after. When a side gives every leg something to compare, one layout must agree;
 * otherwise it can't be judged.
 */
function mixesLegsUp(text: string, legs: SegmentDraft[]): boolean {
  const q = plain(text);
  const places = numberPlaces(q, legs);
  if (!places) return false;
  const all = places.flat().sort((a, b) => a.start - b.start);
  // Airlines also print times bare: "17NOV27 TLV FCO 0830 1120".
  const claimed = legs
    .flatMap((s) => [s.departLocal, s.arriveLocal])
    .flatMap((l) => {
      const time = l && timeOf(l);
      return time ? [time] : [];
    });
  const times = [
    ...clockTimesIn(q),
    ...[...new Set(claimed)].flatMap((time) =>
      [...q.matchAll(new RegExp(`(?<!\\d)${time.replace(':', '')}(?!\\d)`, 'g'))].map((m) => ({
        time,
        index: m.index,
      })),
    ),
  ];
  const dates = datesIn(q).filter((d) => !d.notTravel);

  // "Flights: XQ381 / XQ382" only lists the numbers: nothing around them is theirs. A number at
  // either end that the list has already is where the details stop or start.
  const lists: Place[][] = [];
  all.forEach((p, i) => {
    const last = all[i - 1];
    const apart =
      last && [...times, ...dates].some((x) => x.index >= last.end && x.index < p.start);
    if (!last || apart) lists.push([p]);
    else lists.at(-1)!.push(p);
  });
  const listed = new Set(
    lists.flatMap((list) =>
      list.length < 2
        ? []
        : list.filter((p, i) => {
            const again = list.some((o) => o !== p && o.leg === p.leg);
            return !(again && (i === 0 || i === list.length - 1));
          }),
    ),
  );
  /** The text around leg `i`'s number, up to the numbers of the others. */
  const around = (i: number, side: 'before' | 'after') =>
    places[i]!.filter((p) => !listed.has(p)).map((p) => {
      const others = all.filter((o) => !places[i]!.includes(o));
      return side === 'after'
        ? [p.end, Math.min(q.length, ...others.map((o) => o.start).filter((x) => x >= p.end))]
        : [Math.max(0, ...others.map((o) => o.end).filter((x) => x <= p.start)), p.start];
    }) as [number, number][];
  const inside = (index: number, ranges: [number, number][]) =>
    ranges.some(([a, b]) => index >= a && index < b);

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
  // The nearest time on each side of the number. A lone "3h50" or "3:50" among times like "08:30"
  // is how long the flight takes.
  const padded = /(?<!\d)0\d:\d{2}/.test(q);
  const own = legTimes(q).filter(
    (t) => !/^\d{1,2}\s?h/.test(q.slice(t.index)) && !(padded && /^\d:/.test(q.slice(t.index))),
  );
  const timesSplit = () =>
    legs.every((s, i) => {
      const [before, after] = (['before', 'after'] as const).map((side) =>
        around(i, side).map((range) => own.filter((t) => inside(t.index, [range]))),
      );
      return before!.some(
        (b, k) =>
          b.at(-1)?.time === timeOf(s.departLocal) &&
          (!s.arriveLocal || after![k]![0]?.time === timeOf(s.arriveLocal)),
      );
    });
  // Whatever the layout, a leg's times stand next to its number, with no other number between.
  const strayTimes = () => {
    const near = legs.map((_, i) => {
      const ranges = [...around(i, 'before'), ...around(i, 'after')];
      return new Set(times.filter((t) => inside(t.index, ranges)).map((t) => t.time));
    });
    return (
      near.every((n) => n.size > 1) &&
      legs.some((s, i) =>
        [s.departLocal, s.arriveLocal].some((l) => l && timeOf(l) && !near[i]!.has(timeOf(l)!)),
      )
    );
  };
  const wrong = (ways: (boolean | null)[]) => ways.includes(false) && !ways.includes(true);
  return (
    strayTimes() ||
    (wrong([timesFit('after'), timesFit('before')]) && !timesSplit()) ||
    wrong([datesFit('after'), datesFit('before')])
  );
}

/** Do the legs have what the document says: their dates and times, each on the right leg? */
export function legsAgree(legs: SegmentDraft[], docText: string, yearFits: YearFits): boolean {
  const text = stripForwardHeaders(docText);
  const times = timesIn(text);
  const states = (time: string) => times.has(time) || printsBareTime(text, time);
  const travelTimes = new Set(legTimes(plain(text)).map((t) => t.time));
  let landed: string | undefined;
  for (const s of legs) {
    const dep = timeOf(s.departLocal);
    const arr = s.arriveLocal ? timeOf(s.arriveLocal) : null;
    if (!dep || !states(dep) || (arr && !states(arr))) return false;
    // A connection after a night flight leaves on the day that flight lands.
    if (s.departLocal.slice(0, 10) !== landed && !statesDate(text, s.departLocal, yearFits))
      return false;
    // More times than departures: an arrival was there to read.
    const bareNext = new RegExp(`(?<!\\d)${dep.replace(':', '')}\\s?[-–]?\\s?\\d{4}(?!\\d)`);
    if (!arr && (travelTimes.size > legs.length || bareNext.test(text))) return false;
    if (s.arriveLocal && !arrivalDayFits(s, text, yearFits)) return false;
    landed = s.arriveLocal?.slice(0, 10);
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
