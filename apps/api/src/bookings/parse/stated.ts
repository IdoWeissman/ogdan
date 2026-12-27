/**
 * What a text states: its dates, clock times, amounts and currencies, in the languages confirmations
 * come in. `verify.ts` compares the AI's values with these.
 */

/** Lower-case, no bidi marks, single spaces: how quotes and documents are compared. */
export const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Calendar stamps written out: "20261117T083000" → "2026-11-17 08:30". */
const spelled = (s: string) =>
  s.replace(
    /(?<!\d)(20\d{2})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z?))?(?!\d)/gi,
    (_, y, mo, d, h, mi, utc) => `${y}-${mo}-${d}${h && !utc ? ` ${h}:${mi}` : ''}`,
  );

/** Accents off too, so "août" and "aout" are one word. */
const fold = (s: string) => normalize(s).normalize('NFD').replace(/\p{M}/gu, '');
const plain = (s: string) => fold(spelled(s));

const LOCALES = ['en', 'he', 'it', 'fr', 'es', 'de', 'pt', 'nl'];
const namesOf = (part: 'month' | 'weekday', at: Date) => [
  ...new Set(
    LOCALES.flatMap((l) =>
      (['long', 'short'] as const).map((style) =>
        fold(new Intl.DateTimeFormat(l, { [part]: style, timeZone: 'UTC' }).format(at))
          .replace(/^יום /, '')
          .replace(/[^\p{L}]/gu, ''),
      ),
    ),
  ),
];
const MONTHS = Array.from({ length: 12 }, (_, i) =>
  namesOf('month', new Date(Date.UTC(2026, i, 1))),
);
/** From Sunday: 4 January 2026 was one. */
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  namesOf('weekday', new Date(Date.UTC(2026, 0, 4 + i))),
);

/** Which of the lists' entries a word names, in full or by its start ("sept", "thurs", "במאי"). */
function indexesOf(lists: string[][], word: string): number[] {
  const words = [word, word.replace(/^[בהל](?=[א-ת]{3})/, '')].filter((w) => w.length >= 3);
  return lists.flatMap((names, i) =>
    names.some((name) => words.some((w) => name.startsWith(w))) ? [i] : [],
  );
}

interface StatedDate {
  day: number;
  /** 1 = January. */
  month: number;
  year: number | null;
  /** Weekdays named right before the date (0 = Sunday); empty when none is. */
  weekdays: number[];
  index: number;
}

const RANGE = String.raw`\s*(?:[-–—]|to|until|and|al|au|a|bis|עד)\s*`;
const YEAR = String.raw`(?:[\s,.]*(?:del?\s+)?(20\d{2})(?!\d)|\s?['’](\d{2})(?!\d))?`;
/** "14 May 2027", "14-17 maggio", "17NOV27", "14 de mayo de 2027", "14 במאי". */
const DAY_FIRST = new RegExp(
  String.raw`(?<!\d)(?:(\d{1,2})\.?${RANGE})?(?<!\d)(\d{1,2})(?:st|nd|rd|th|er)?[.ºª°]?(-|\s*)(?:(?:of|de|di)\s+)?(?:ב-?\s?)?(\p{L}{3,})['’׳]?(?:(?<=\d{1,2}\p{L}+)(\d{2})(?!\d)|-(\d{2})(?!\d)|${YEAR})`,
  'gu',
);
/** "May 14, 2027", "May 14-17, 2027". */
const MONTH_FIRST = new RegExp(
  String.raw`(?<!\p{L})(\p{L}{3,})[.'’׳]?\s*(\d{1,2})(?!\d)(?:st|nd|rd|th)?(?:${RANGE}(\d{1,2})(?!\d)(?:st|nd|rd|th)?)?${YEAR}`,
  'gu',
);
const ISO = /(?<!\d)(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g;
/** "14/05/2027", "14.5.27", "14-17/05/2027", and "14/05" or "14.05." with no year. */
const NUMERIC = new RegExp(
  String.raw`(?<![\d/]|\d[.-])(?:(\d{1,2})\.?\s?[-–]\s?)?(\d{1,2})\s?([./-])\s?(\d{1,2})(?:\s?\3\s?(20\d{2}|\d{2}))?(?!\d|[/-]\d)`,
  'g',
);

/** Clock times written so they can't be anything else, taken out before looking for dates. */
const CLOCK =
  /(?<!\d)\d{1,2}(?::\d{2}){1,2}(?!\d)|(?<![\d.,:])\d{1,2}(?:[.h]\d{2})?\s?(?:[ap]\.?\s?m\b\.?|h\b|uhr\b)/g;

/** Every date a text states, in order. */
function datesIn(text: string): StatedDate[] {
  const q = plain(text).replace(CLOCK, (t) => ' '.repeat(t.length));
  const out: StatedDate[] = [];
  const add = (index: number, day: string, months: number[], year: string | undefined) => {
    const before = /(\p{L}+)['’׳.]?[\s,]*(?:the\s|ה-?|den\s|il\s|le\s|el\s)?$/u.exec(
      q.slice(Math.max(0, index - 20), index),
    )?.[1];
    for (const month of months)
      if (Number(day) >= 1 && Number(day) <= 31 && month >= 1 && month <= 12)
        out.push({
          day: Number(day),
          month,
          year: year ? Number(year.length === 2 ? `20${year}` : year) : null,
          weekdays: before ? indexesOf(WEEKDAYS, before) : [],
          index,
        });
  };
  for (const m of q.matchAll(ISO)) add(m.index, m[3]!, [Number(m[2])], m[1]);
  for (const m of q.matchAll(NUMERIC)) {
    const [, from, a, , b, year] = m;
    add(m.index, a!, [Number(b)], year);
    add(m.index, b!, [Number(a)], year);
    if (from) add(m.index, from, [Number(b)], year);
  }
  for (const m of q.matchAll(DAY_FIRST)) {
    const months = indexesOf(MONTHS, m[4]!).map((i) => i + 1);
    // "17NOV 2030" on a ticket is half past eight in the evening as easily as a year.
    const years =
      m[7] && !m[3]
        ? [m[7], undefined]
        : [m[5] ?? (m[3] === '-' ? m[6] : undefined) ?? m[7] ?? m[8]];
    for (const year of years) {
      add(m.index, m[2]!, months, year);
      if (m[1]) add(m.index, m[1], months, year);
    }
  }
  for (const m of q.matchAll(MONTH_FIRST)) {
    const months = indexesOf(MONTHS, m[1]!).map((i) => i + 1);
    add(m.index, m[2]!, months, m[4] ?? m[5]);
    if (m[3]) add(m.index, m[3], months, m[4] ?? m[5]);
  }
  return out.sort((a, b) => a.index - b.index);
}

/**
 * Does the text state this date ("YYYY-MM-DD…")? One without a year counts when the date after it
 * in a range gives the year, when its weekday fits, or when `yearFits` accepts the year.
 */
export function statesDate(
  text: string,
  value: string,
  yearFits: (date: string) => boolean = () => false,
): boolean {
  const [y, mo, d] = value.slice(0, 10).split('-').map(Number);
  const dates = datesIn(text);
  return dates.some((s) => {
    if (s.day !== d || s.month !== mo) return false;
    if (s.year) return s.year === y;
    // "Dec 30 - Jan 2, 2027" starts in 2026.
    const next = dates.find((n) => n.year && n.index > s.index && n.index - s.index < 40);
    if (next && next.year! - (s.month > next.month ? 1 : 0) === y) return true;
    if (s.weekdays.length)
      return s.weekdays.includes(new Date(`${value.slice(0, 10)}T00:00:00Z`).getUTCDay());
    return yearFits(value.slice(0, 10));
  });
}

/** Clock times a text states, as "HH:mm": "15:00", "15.00", "15h", "7-9 PM", "ore 19", "8 בערב". */
export function timesIn(text: string): Set<string> {
  const q = plain(text);
  const out = new Set<string>();
  const add = (hour: string, minute: string | undefined, half?: string) => {
    const h = Number(hour);
    const m = Number(minute ?? 0);
    if (h > 24 || m > 59) return;
    const at = half === 'p' ? (h % 12) + 12 : half === 'a' ? h % 12 : h % 24;
    out.add(`${String(at).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  };
  const HALF = String.raw`\s?([ap])\.?\s?m\b`;
  // With a colon it is a time whatever stands before it ("Check-in:15:00").
  for (const m of q.matchAll(
    new RegExp(String.raw`(?<!\d|\d:)(\d{1,2}):(\d{2})(?::\d{2})?(?!\d)(?:${HALF})?`, 'g'),
  ))
    add(m[1]!, m[2], m[3]);
  for (const m of q.matchAll(
    /(?<!\d|\d[.,:])(\d{1,2})(?:\s?[.h]\s?(\d{2})(?!\d|\.\d))?\s?(?:([ap])\.?\s?m\b|h\b|uhr\b)/g,
  ))
    add(m[1]!, m[2], m[3]);
  for (const m of q.matchAll(/(?<!\d|\d[.,:])(\d{1,2})[.h](\d{2})(?!\d|\.\d)/g)) add(m[1]!, m[2]);
  // A range says AM or PM once: "7:30-9:30 PM" starts at 19:30 (or 07:30, already added).
  for (const m of q.matchAll(
    new RegExp(
      String.raw`(?<!\d|\d[.,:])(\d{1,2})(?:[:.](\d{2}))?\s?(?:[-–—]|to|until)\s?\d{1,2}(?:[:.]\d{2})?${HALF}`,
      'g',
    ),
  )) {
    add(m[1]!, m[2], 'a');
    if (m[3] === 'p') add(m[1]!, m[2], 'p');
  }
  for (const m of q.matchAll(/(?<!\p{L})(?:ore|alle|um|בשעה|שעה)[\s:]*(\d{1,2})(?![\d:/]|\.\d)/gu))
    add(m[1]!, undefined);
  for (const m of q.matchAll(
    /(?<!\d|\d[.,:])(\d{1,2})(?::(\d{2}))?\s?(?:בערב|בלילה|בצהריים|אחר הצהריים|אחה["'״׳]*צ)/g,
  ))
    add(m[1]!, m[2], 'p');
  // Airline tickets: "830A 1120P".
  for (const m of q.matchAll(/(?<!\d)(\d{1,2})(\d{2})([ap])\b/g)) add(m[1]!, m[2], m[3]);
  if (/\bnoon\b/.test(q)) out.add('12:00');
  if (/\bmidnight\b/.test(q)) out.add('00:00');
  return out;
}

/** Airline tickets print times without a separator: "TLV FCO 17NOV 0830 1120". */
export const printsBareTime = (text: string, time: string) =>
  new RegExp(`(^|\\D)${time.replace(':', '')}(\\D|$)`).test(text);

/** Every amount in a text as a number: "USD 1,450.00", "1.450,00 €" and "1 450" are all 1450. */
export function amountsIn(text: string): number[] {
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
const DOLLARS = 'USD CAD AUD NZD SGD HKD MXN ARS CLP COP TWD BRL';
const SYMBOLS: [RegExp, string][] = [
  [/€|\beuros?\b|אירו|יורו/i, 'EUR'],
  [/£|\bpounds?\b|ליש["״']ט/i, 'GBP EGP'],
  [/₪|(?<!\p{L})ש["״']?ח(?!\p{L})|שקל|\bNIS\b|\bshekels?\b/iu, 'ILS'],
  [/\$|\bdollars?\b|דולר/i, DOLLARS],
  [/¥|円|\byen\b|\byuan\b/i, 'JPY CNY'],
  [/₹|\bRs\b|\brupees?\b/i, 'INR PKR LKR NPR'],
  [/₺|\bTL\b/i, 'TRY'],
  [/₩|\bwon\b/i, 'KRW'],
  [/฿|\bbaht\b/i, 'THB'],
  [/\bkr\b|\d:-/i, 'SEK NOK DKK ISK'],
  [/zł/i, 'PLN'],
  [/kč/i, 'CZK'],
  [/\bft\b/i, 'HUF'],
  [/\bs?fr\b/i, 'CHF'],
  [/\bR\s?\d/, 'ZAR'],
  [/\bDhs?\b/i, 'AED MAD'],
  [/\blei\b/i, 'RON MDL'],
  [/лв/i, 'BGN'],
  [/₾|\blari\b/i, 'GEL'],
  [/₫/, 'VND'],
  [/₱/, 'PHP'],
  [/₴/, 'UAH'],
  [/₽/, 'RUB'],
  [/S\/\s?\d/, 'PEN'],
];
/** Currencies a text names, by code, symbol or word ("$" can be several). */
export const currenciesIn = (text: string) =>
  new Set([
    ...(text.match(/(?<![A-Z])[A-Z]{3}(?![A-Z])/g) ?? []).filter((c) => CODES.has(c)),
    ...SYMBOLS.flatMap(([re, codes]) => (re.test(text) ? codes.split(' ') : [])),
  ]);
