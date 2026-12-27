import { localToInstant } from '../../lib/time.js';
import type { Draft } from './types.js';

export type Evidence = Partial<
  Record<'confirmationCode' | 'startLocal' | 'endLocal' | 'price', string>
>;

/** Lower-case, no bidi marks, single spaces: how quotes and documents are compared. */
export const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/[‎‏‪-‮⁦-⁩]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Accents off, so "août" and "aout" are one word. */
const plain = (s: string) => normalize(s).normalize('NFD').replace(/\p{M}/gu, '');

/** Languages confirmations come in; month names are matched in all of them. */
const LOCALES = ['en', 'he', 'it', 'fr', 'es', 'de', 'pt', 'nl'];
/** Month names by month (0 = January), long and short, in every language above. */
const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => [
  ...new Set(
    LOCALES.flatMap((l) =>
      (['long', 'short'] as const).map((month) =>
        plain(
          new Intl.DateTimeFormat(l, { month, timeZone: 'UTC' }).format(
            new Date(Date.UTC(2026, i, 1)),
          ),
        ).replace(/[^\p{L}]/gu, ''),
      ),
    ),
  ),
]);
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Is this word the month's name, or the start of it ("sept", "נוב", "בנובמבר")? */
const namesMonth = (word: string, month: number) =>
  [word, word.replace(/^ב(?=[א-ת]{3})/, '')].some((w) =>
    MONTH_NAMES[month - 1]!.some((name) => name === w || (w.length >= 3 && name.startsWith(w))),
  );

/** Calendar stamps written out: "20261117T083000" → "2026-11-17 08:30". */
const spelled = (s: string) =>
  s.replace(
    /(?<!\d)(20\d{2})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z?))?(?!\d)/gi,
    (_, y, mo, d, h, mi, utc) => `${y}-${mo}-${d}${h && !utc ? ` ${h}:${mi}` : ''}`,
  );

/** Does the text state this date ("YYYY-MM-DD…")? Its day, its month and any year must agree. */
function statesDate(text: string, value: string): boolean {
  const [, y, mo, d] = /^(\d{4})-(\d{2})-(\d{2})/.exec(value) ?? [];
  if (!y || !mo || !d) return false;
  const q = plain(spelled(text));
  const count = (n: string) =>
    (q.match(/\d+/g) ?? []).filter((x) => Number(x) === Number(n)).length;
  const words = q.match(/\p{L}+/gu) ?? [];
  if (!count(d)) return false;
  if (!words.some((w) => namesMonth(w, Number(mo)))) {
    // No month by name, so by number: apart from the day's when both are the same (03/03).
    if (words.some((w) => MONTH_NAMES.some((names) => names.includes(w)))) return false;
    if (count(mo) < (Number(mo) === Number(d) ? 2 : 1)) return false;
  }
  const years = [
    ...(q.match(/(?<!\d)20\d{2}(?!\d)/g) ?? []),
    // "14/05/27", "18 Nov '26"
    ...[...q.matchAll(/\d{1,2}[./-]\d{1,2}[./-](\d{2})(?!\d)|['’](\d{2})(?!\d)/g)].map(
      (m) => `20${m[1] ?? m[2]}`,
    ),
  ];
  if (years.length && !years.includes(y)) return false;
  // "Fri 14 May" can't be a Saturday: this is how a guessed year shows.
  const days = words.flatMap((w) => {
    const at = /^(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?$/.test(w)
      ? WEEKDAYS.indexOf(w.slice(0, 3))
      : -1;
    return at < 0 ? [] : [at];
  });
  return !days.length || days.includes(new Date(`${y}-${mo}-${d}T00:00:00Z`).getUTCDay());
}

/** Does some place in the document (up to four lines together) state this date? */
function documentStatesDate(doc: string, value: string): boolean {
  const lines = doc.split(/\n+/).filter((l) => l.trim());
  return [1, 2, 3, 4].some((n) =>
    lines.some((_, i) => statesDate(lines.slice(i, i + n).join(' '), value)),
  );
}

/** Clock times a text states, as "HH:mm": "15:00", "15.00", "15h", "3 PM", "noon". */
function timesIn(text: string): Set<string> {
  const q = plain(spelled(text));
  const out = new Set<string>();
  const add = (h: number, m: number) =>
    out.add(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  for (const m of q.matchAll(
    /(?<![\d.,:])(\d{1,2})(?:\s?[:.h]\s?(\d{2}))?(?!\d|\.\d)\s*(a\.?m\b|p\.?m\b|h\b|uhr\b)?/g,
  )) {
    const h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    const half = m[3]?.[0];
    if ((!m[2] && !m[3]) || h > 24 || min > 59) continue;
    if (half === 'p') add((h % 12) + 12, min);
    else if (half === 'a') add(h % 12, min);
    else add(h % 24, min);
  }
  if (/\bnoon\b/.test(q)) add(12, 0);
  if (/\bmidnight\b/.test(q)) add(0, 0);
  return out;
}

/** Airline tickets print times without a separator: "TLV FCO 17NOV 0830 1120". */
const printsBareTime = (text: string, time: string) =>
  new RegExp(`(^|\\D)${time.replace(':', '')}(\\D|$)`).test(text);

const timeOf = (value: string) => (value.length > 10 ? value.slice(11, 16) : null);

/** Every amount in a text as a number: "USD 1,450.00", "1.450,00 €" and "1 450" are all 1450. */
function amountsIn(text: string): number[] {
  const toNumber = (raw: string) => {
    const t = raw.replace(/[\s'’]/g, '');
    const cents = /[.,](\d{1,2})$/.exec(t);
    const whole = (cents ? t.slice(0, cents.index) : t).replace(/\D/g, '');
    return Number(`${whole}.${cents?.[1] ?? 0}`);
  };
  return [
    ...(text.match(/\d+(?:[.,'’]\d+)*/g) ?? []),
    ...(text.match(/\d{1,3}(?:\s\d{3})+(?:[.,]\d{1,2})?(?!\d)/g) ?? []),
  ].map(toNumber);
}

/** Currency codes, less the two that are also words in capitals ("ALL TAXES INCLUDED"). */
const CODES = new Set(Intl.supportedValuesOf('currency').filter((c) => c !== 'ALL' && c !== 'TOP'));
const SYMBOLS: [RegExp, string[]][] = [
  [/€|\beuros?\b/i, ['EUR']],
  [/£|\bpounds?\b/i, ['GBP']],
  [/₪|ש["״']ח|\bNIS\b|\bshekels?\b/i, ['ILS']],
  [
    /\$|\bdollars?\b/i,
    ['USD', 'BRL', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'MXN', 'ARS', 'CLP', 'COP', 'TWD'],
  ],
  [/¥|円/, ['JPY', 'CNY']],
  [/₹/, ['INR']],
  [/₺/, ['TRY']],
  [/₩/, ['KRW']],
  [/฿/, ['THB']],
  [/\bkr\b/i, ['SEK', 'NOK', 'DKK', 'ISK']],
  [/zł/i, ['PLN']],
  [/kč/i, ['CZK']],
  [/\bft\b/i, ['HUF']],
  [/\bfr\b/i, ['CHF']],
];
/** Currencies a text names, by code or symbol ("$" can be several). */
const currenciesIn = (text: string) =>
  new Set([
    ...(text.match(/(?<![A-Z])[A-Z]{3}(?![A-Z])/g) ?? []).filter((c) => CODES.has(c)),
    ...SYMBOLS.flatMap(([re, codes]) => (re.test(text) ? codes : [])),
  ]);

/** Does the quote state this value? (The model can't quote one thing and record another.) */
function supports(field: keyof Evidence, value: string, quote: string, doc: string | null) {
  switch (field) {
    case 'confirmationCode':
      return normalize(quote)
        .replace(/[\s-]/g, '')
        .includes(value.toLowerCase().replace(/[\s-]/g, ''));
    case 'price':
      // "1450.00" is supported by "USD 1,450.00", "1450" or "1.450,00", but not by "14500".
      return amountsIn(quote).includes(Number(value));
    default: {
      if (!statesDate(quote, value)) return false;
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
export function fieldsToCheck(d: Draft, evidence: Evidence, docText: string | null): string[] {
  const out = new Set<string>();
  const doc = docText ? normalize(docText) : null;

  for (const field of ['confirmationCode', 'startLocal', 'endLocal', 'price'] as const) {
    const value = d[field];
    // Legs carry their own times; the booking's start/end are derived from them.
    if (!value || (d.segments.length && (field === 'startLocal' || field === 'endLocal'))) continue;
    const quote = evidence[field]?.trim() ?? '';
    if (!quote || !supports(field, value, quote, docText)) out.add(field);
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
      if (!documentStatesDate(docText, s.departLocal)) out.add('segments');
    }
  }
  return [...out];
}
