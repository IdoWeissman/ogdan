import { localToInstant } from '../../lib/time.js';
import { legsAgree } from './legs.js';
import {
  clockTimesIn,
  currenciesIn,
  datesIn,
  normalize,
  plain,
  pricesIn,
  printsBareTime,
  statesDate,
  timesIn,
  type StatedDate,
  type YearFits,
} from './stated.js';
import type { AiContext, Draft } from './types.js';

export type Evidence = Partial<
  Record<'confirmationCode' | 'startLocal' | 'endLocal' | 'price', string>
>;

const DAY = 86_400_000;
const timeOf = (value: string) => (value.length > 10 ? value.slice(11, 16) : null);

/** What an answer is checked against. `text` is null for photos and scanned PDFs. */
interface Source {
  text: string | null;
  yearFits: YearFits;
  trip: AiContext['trip'];
}

/**
 * Accepts the year of a date whose text gives none: the trip's when that day falls in the trip,
 * else within the year after the email, or one the document states elsewhere. With neither to go
 * by, a weekday that agrees is enough. Any other year is a guess to check.
 */
const yearCheck =
  (docText: string | null, context: AiContext | undefined): YearFits =>
  (date, weekday) => {
    const at = Date.parse(date);
    const { trip, sentAt } = context ?? {};
    if (docText && statesDate(docText, date)) return true;
    if (!trip && !sentAt) return weekday;
    if (trip) {
      const from = Date.parse(trip.startDate) - 3 * DAY;
      const to = Date.parse(trip.endDate) + 3 * DAY;
      const inTrip = (t: number) => t >= from && t <= to;
      const years = [new Date(from).getUTCFullYear(), new Date(to).getUTCFullYear()];
      if (years.some((y) => inTrip(Date.parse(`${y}${date.slice(4)}`)))) return inTrip(at);
    }
    return !!sentAt && at >= sentAt.getTime() - DAY && at < sentAt.getTime() + 364 * DAY;
  };

const LABELS = {
  startLocal: String.raw`check[\s-]?in|arrival|צ['’׳]?ק[\s-]?אין|כניסה|arrivo|arrivee|anreise|entrada|llegada`,
  endLocal: String.raw`check[\s-]?out|departure|צ['’׳]?ק[\s-]?אאוט|יציאה|עזיבה|partenza|depart|abreise|salida`,
};

/** Hours written right after the field's label: "Check-in from 15:00, check-out by 11:00". */
function labelledTimes(field: 'startLocal' | 'endLocal', text: string): Set<string> {
  const q = plain(text);
  const other = LABELS[field === 'startLocal' ? 'endLocal' : 'startLocal'];
  const times = clockTimesIn(q);
  const out = new Set<string>();
  for (const m of q.matchAll(new RegExp(LABELS[field], 'g'))) {
    const from = m.index + m[0].length;
    // Up to the other label or the end of the sentence.
    const span = q.slice(from, from + 60).split(new RegExp(`${other}|\\. (?=\\p{L}{2})`, 'u'))[0]!;
    for (const t of times) if (t.index >= from && t.index < from + span.length) out.add(t.time);
  }
  return out;
}

/**
 * Is the quoted date labelled in the document as another one ("Booked on" just before the quote),
 * or is it the wrong way round for the trip ("05/06" read as 5 June for a trip in May)?
 */
function anotherDate(value: string, quote: string, { text, trip }: Source): boolean {
  const [y, month, day] = value.slice(0, 10).split('-');
  const isValue = (d: StatedDate) => d.month === Number(month) && d.day === Number(day);
  const inTrip = (date: string) => !!trip && date >= trip.startDate && date <= trip.endDate;
  if (!inTrip(value.slice(0, 10)) && inTrip(`${y}-${day}-${month}`)) {
    const stated = datesIn(quote);
    const eitherWay = (d: StatedDate) =>
      stated.some((o) => o.index === d.index && o.month === Number(day) && o.day === Number(month));
    if (stated.filter(isValue).every(eitherWay)) return true;
  }
  if (!text) return false;
  const [doc, q] = [plain(text), plain(quote)];
  let found = false;
  for (let at = doc.indexOf(q); at >= 0; at = doc.indexOf(q, at + 1)) {
    const from = Math.max(0, at - 60);
    const own = datesIn(doc.slice(from, at + q.length)).filter(
      (d) => isValue(d) && d.index >= at - from,
    );
    if (own.some((d) => !d.notTravel)) return false;
    found ||= own.length > 0;
  }
  return found;
}

/** Does the quote state this value? (The model can't quote one thing and record another.) */
function supports(d: Draft, field: keyof Evidence, value: string, quote: string, source: Source) {
  switch (field) {
    case 'confirmationCode':
      return normalize(quote)
        .replace(/[\s-]/g, '')
        .includes(value.toLowerCase().replace(/[\s-]/g, ''));
    case 'price':
      return pricesFor(quote).some((p) => p.amount === Number(value));
    default: {
      if (!statesDate(quote, value, source.yearFits)) return false;
      if (anotherDate(value, quote, source)) return false;
      const time = timeOf(value);
      const stated = timesIn(quote);
      // The quote gives an hour that wasn't recorded.
      if (!time) return !stated.size;
      if (stated.has(time) || printsBareTime(quote, time)) return true;
      if (stated.size) return false;
      if (!source.text) return true;
      // The hour is often apart from the date ("Check-in from 3 PM" in the policy).
      const labelled = d.type === 'STAY' ? labelledTimes(field, source.text) : new Set<string>();
      return (labelled.size ? labelled : timesIn(source.text)).has(time);
    }
  }
}

/**
 * The amounts a quote gives as the price: its total when one is labelled, else the largest that
 * isn't a tax or a deposit.
 */
function pricesFor(quote: string) {
  const prices = pricesIn(quote);
  const totals = prices.filter((p) => p.label === 'total');
  if (totals.length) return totals;
  const whole = prices.filter((p) => p.label !== 'part');
  const largest = Math.max(...whole.map((p) => p.amount));
  return whole.filter((p) => p.amount === largest);
}

/** Currencies the price can be in: those beside it, else in its quote, else in the document. */
function currenciesFor(price: string, quote: string, docText: string | null): Set<string> | null {
  const beside = pricesIn(quote).find((p) => p.amount === Number(price) && p.currencies.size);
  const inQuote = beside?.currencies ?? currenciesIn(quote);
  if (!inQuote.size) return docText ? currenciesIn(docText) : null;
  if (inQuote.size === 1 || !docText) return inQuote;
  // A bare "$" is the dollar that the document writes beside another amount ("USD 60 per day").
  const exact = pricesIn(docText).flatMap((p) =>
    p.currencies.size === 1 ? [...p.currencies] : [],
  );
  const named = exact.filter((c) => inQuote.has(c));
  return named.length ? new Set(named) : inQuote;
}

const instant = (local: string | null | undefined, tz: string | null | undefined) => {
  if (!local || local.length < 16) return null;
  try {
    return localToInstant(local, tz || 'UTC').getTime();
  } catch {
    return null;
  }
};

/**
 * Fields of an AI draft that need a human look. A value is trusted when its quote appears in the
 * document and states that value, and when it passes simple consistency checks.
 * `docText` is null for photos and scanned PDFs: then only the consistency checks run.
 */
export function fieldsToCheck(
  d: Draft,
  evidence: Evidence,
  docText: string | null,
  context?: AiContext,
): string[] {
  const source: Source = {
    text: docText,
    yearFits: yearCheck(docText, context),
    trip: context?.trip,
  };
  const out = new Set<string>();
  const doc = docText ? normalize(docText) : null;

  for (const field of ['confirmationCode', 'startLocal', 'endLocal', 'price'] as const) {
    const value = d[field];
    // Legs carry their own times; the booking's start/end are derived from them.
    if (!value || (d.segments.length && (field === 'startLocal' || field === 'endLocal'))) continue;
    const quote = evidence[field]?.trim() ?? '';
    if (!quote || !supports(d, field, value, quote, source)) out.add(field);
    else if (doc && !doc.includes(normalize(quote))) out.add(field);
  }

  // The currency must be one the quote names, else one the document does.
  if (d.price && d.currency) {
    const named = currenciesFor(d.price, evidence.price ?? '', docText);
    if (named && !named.has(d.currency)) out.add('currency');
  }

  // Consistency: things that can't be true of a real booking.
  const start = instant(d.startLocal, d.timeZone);
  const end = instant(d.endLocal, d.timeZone);
  if (start !== null && end !== null && end < start) out.add('endLocal');
  if (
    d.type === 'STAY' &&
    d.startLocal &&
    d.endLocal &&
    d.endLocal.slice(0, 10) <= d.startLocal.slice(0, 10)
  )
    out.add('endLocal');
  if ((d.price && !d.currency) || (!d.price && d.currency)) out.add('price');
  let previous: number | null = null;
  for (const s of d.segments) {
    const dep = instant(s.departLocal, s.departTz);
    const arr = instant(s.arriveLocal, s.arriveTz);
    if (dep !== null && arr !== null && arr < dep) out.add('segments');
    // No flight takes longer: the arrival day is wrong.
    if (d.type === 'FLIGHT' && dep !== null && arr !== null && arr - dep > 1.5 * DAY)
      out.add('segments');
    if (dep !== null && previous !== null && dep < previous) out.add('segments');
    previous = arr ?? dep ?? previous;
  }
  if (doc && d.carRental?.drivers.length) {
    // A driver is someone the document names: each part of the name must appear in it.
    const named = (n: string) =>
      normalize(n)
        .split(' ')
        .every((part) => doc.includes(part));
    if (!d.carRental.drivers.every(named)) out.add('carRental.drivers');
  }
  if (doc) {
    // Flight numbers must appear in the document ("XQ 381" matches "XQ381").
    const compact = doc.replace(/\s/g, '');
    for (const s of d.segments)
      if (s.number && !compact.includes(s.number.toLowerCase().replace(/\s/g, '')))
        out.add('segments');
  }
  // A leg's own times have no quote, so the document must state them. Calendar files are left out:
  // they may be in UTC, and their legs are exact and replace the model's anyway.
  if (docText && d.segments.length && !/BEGIN:VCALENDAR/i.test(docText)) {
    if (!legsAgree(d.segments, docText, source.yearFits)) out.add('segments');
  } else if (d.segments.some((s) => !timeOf(s.departLocal))) out.add('segments');
  return [...out];
}
