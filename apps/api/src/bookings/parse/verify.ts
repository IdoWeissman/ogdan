import { localToInstant } from '../../lib/time.js';
import {
  amountsIn,
  currenciesIn,
  normalize,
  printsBareTime,
  statesDate,
  timesIn,
} from './stated.js';
import type { AiContext, Draft } from './types.js';

export type Evidence = Partial<
  Record<'confirmationCode' | 'startLocal' | 'endLocal' | 'price', string>
>;

const DAY = 86_400_000;
const timeOf = (value: string) => (value.length > 10 ? value.slice(11, 16) : null);

/**
 * Accepts the year of a date whose text gives none: around the trip, within the year after the
 * email, or stated with its year elsewhere in the document. Any other year is a guess to check.
 */
const yearCheck = (docText: string | null, context: AiContext | undefined) => (date: string) => {
  const at = Date.parse(date);
  const { trip, sentAt } = context ?? {};
  if (
    trip &&
    at >= Date.parse(trip.startDate) - 3 * DAY &&
    at <= Date.parse(trip.endDate) + 3 * DAY
  )
    return true;
  if (sentAt && at >= sentAt.getTime() - DAY && at < sentAt.getTime() + 364 * DAY) return true;
  return !!docText && statesDate(docText, date);
};

/** Does the quote state this value? (The model can't quote one thing and record another.) */
function supports(
  field: keyof Evidence,
  value: string,
  quote: string,
  doc: string | null,
  yearFits: (date: string) => boolean,
) {
  switch (field) {
    case 'confirmationCode':
      return normalize(quote)
        .replace(/[\s-]/g, '')
        .includes(value.toLowerCase().replace(/[\s-]/g, ''));
    case 'price':
      // "1450.00" is supported by "USD 1,450.00", "1450" or "1.450,00", but not by "14500".
      return amountsIn(quote).includes(Number(value));
    default: {
      if (!statesDate(quote, value, yearFits)) return false;
      const time = timeOf(value);
      if (!time) return true;
      const stated = timesIn(quote);
      if (stated.has(time) || printsBareTime(quote, time)) return true;
      if (stated.size) return false;
      // The hour is often apart from the date ("Check-in from 3 PM" in the policy).
      return !doc || timesIn(doc).has(time);
    }
  }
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
  const yearFits = yearCheck(docText, context);
  const out = new Set<string>();
  const doc = docText ? normalize(docText) : null;

  for (const field of ['confirmationCode', 'startLocal', 'endLocal', 'price'] as const) {
    const value = d[field];
    // Legs carry their own times; the booking's start/end are derived from them.
    if (!value || (d.segments.length && (field === 'startLocal' || field === 'endLocal'))) continue;
    const quote = evidence[field]?.trim() ?? '';
    if (!quote || !supports(field, value, quote, docText, yearFits)) out.add(field);
    else if (doc && !doc.includes(normalize(quote))) out.add(field);
  }

  // The currency must be one the quote names, else one the document does.
  if (d.price && d.currency) {
    const quoted = currenciesIn(evidence.price ?? '');
    const named = quoted.size ? quoted : docText ? currenciesIn(docText) : null;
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
  if (docText && !/BEGIN:VCALENDAR/i.test(docText)) {
    const times = timesIn(docText);
    const states = (local: string | null | undefined) => {
      const time = local && timeOf(local);
      return !time || times.has(time) || printsBareTime(docText, time);
    };
    for (const s of d.segments) {
      if (!timeOf(s.departLocal) || !states(s.departLocal) || !states(s.arriveLocal))
        out.add('segments');
      if (!statesDate(docText, s.departLocal, yearFits)) out.add('segments');
    }
  }
  return [...out];
}
