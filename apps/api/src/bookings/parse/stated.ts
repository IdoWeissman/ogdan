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
/** Text as the readers below see it; an index into it is an index into theirs. */
export const plain = (s: string) => fold(spelled(s));

const LOCALES = ['en', 'he', 'it', 'fr', 'es', 'de', 'pt', 'nl', 'pl', 'cs', 'el', 'ru'];
const namesOf = (part: 'month' | 'weekday', at: Date) => [
  ...new Set(
    LOCALES.flatMap((l) =>
      (['long', 'short'] as const).map((style) =>
        // With a day beside it, as in a date: Polish says "14 maja", not "maj".
        fold(
          new Intl.DateTimeFormat(l, { day: 'numeric', [part]: style, timeZone: 'UTC' })
            .formatToParts(at)
            .find((p) => p.type === part)?.value ?? '',
        )
          .replace(/^יום /, '')
          .replace(/[^\p{L}]/gu, ''),
      ),
    ),
  ),
];
/** Spellings the language data doesn't have, by month (0 = January). */
const MORE_MONTHS: Record<number, string[]> = { 2: ['מרס', 'mrz'], 8: ['sept'] };
const MONTHS = Array.from({ length: 12 }, (_, i) => [
  ...namesOf('month', new Date(Date.UTC(2026, i, 1))),
  ...(MORE_MONTHS[i] ?? []),
]);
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

export interface StatedDate {
  day: number;
  /** 1 = January. */
  month: number;
  year: number | null;
  /** Weekdays named right before the date (0 = Sunday); empty when none is. */
  weekdays: number[];
  index: number;
  /** Labelled as the day it was booked, issued or paid, a birthday, or until when it can be cancelled. */
  notTravel: boolean;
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

/** 2027年5月14日 */
const JAPANESE = /(20\d{2})年(\d{1,2})月(\d{1,2})日/g;
/** "14/05-17/05/2027", "14.05.-17.05.2027": two days with nothing around the dash. */
const NUMERIC_RANGE =
  /(?<![\d/.-])(\d{1,2})([./])(\d{1,2})\.?\s?[-–]\s?(\d{1,2})\2(\d{1,2})(?:\2(20\d{2}|\d{2}))?(?!\d)/g;

/** What comes before a date that isn't one to travel on. */
const OTHER_DATE = [
  /(?:booked|issued|ordered|purchased|paid|(?:booking|order|issue|purchase|payment) date|date of issue|prenotato|emesso|reserve|emis|gebucht|ausgestellt|reservado|emitido|הוזמן|הונפק|שולם|תאריך (?:ה?הזמנה|הנפקה|תשלום))(?: (?:on|il|le|am|el|em|ב))?[\s:]*(?:(?!(?:for|from|per|pour|para|fur|ab|von|dal)\b)\p{L}{2,9}[\s,.]+)?$/u,
  /(?<!\p{L})(?:date of birth|birth date|nato il|ne le|geboren|תאריך לידה)(?: on)?[\s:]*$/u,
  /(?:cancel|refund|annul|storn|kostenlos|rimbors|ביטול)[^.]{0,40}(?:until|till|before|by|up to|bis|entro(?: il)?|fino al|jusqu'au|avant le|hasta(?: el)?|עד)(?: (?:the|zum))?[\s:]*(?:\p{L}{2,9}[\s,.]+)?$/u,
];

/** Every date a text states, in order. */
export function datesIn(text: string): StatedDate[] {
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
          notTravel: OTHER_DATE.some((re) => re.test(q.slice(Math.max(0, index - 60), index))),
        });
  };
  for (const m of q.matchAll(ISO)) add(m.index, m[3]!, [Number(m[2])], m[1]);
  for (const m of q.matchAll(JAPANESE)) add(m.index, m[3]!, [Number(m[2])], m[1]);
  for (const m of q.matchAll(NUMERIC)) {
    const [, from, a, , b, year] = m;
    add(m.index, a!, [Number(b)], year);
    add(m.index, b!, [Number(a)], year);
    if (from) add(m.index, from, [Number(b)], year);
  }
  for (const m of q.matchAll(NUMERIC_RANGE)) {
    const [, a, sep, b, c, d, year] = m;
    const second = m.index + m[0].lastIndexOf(`${c}${sep}${d}`);
    add(m.index, a!, [Number(b)], undefined);
    add(m.index, b!, [Number(a)], undefined);
    add(second, c!, [Number(d)], year);
    add(second, d!, [Number(c)], year);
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

/** Can a date written without a year be this one? `weekday`: a weekday beside it agrees. */
export type YearFits = (date: string, weekday: boolean) => boolean;

/**
 * Does the text state this date ("YYYY-MM-DD…")? One without a year counts when the date after it
 * in a range gives the year, or when `yearFits` accepts it and any weekday beside it agrees.
 */
export function statesDate(text: string, value: string, yearFits: YearFits = () => false): boolean {
  const date = value.slice(0, 10);
  const [y, mo, d] = date.split('-').map(Number);
  // "Booked on 10 Feb 2027 for 14 May 2027": only the second is the booking's.
  const dates = datesIn(text).filter((s) => !s.notTravel);
  return dates.some((s) => {
    if (s.day !== d || s.month !== mo) return false;
    if (s.year) return s.year === y;
    // "Dec 30 - Jan 2, 2027" starts in 2026.
    const next = dates.find((n) => n.year && n.index > s.index && n.index - s.index < 40);
    if (next && next.year! - (s.month > next.month ? 1 : 0) === y) return true;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (s.weekdays.length && !s.weekdays.includes(weekday)) return false;
    return yearFits(date, s.weekdays.length > 0);
  });
}

/** Words after an hour that say which half of the day it is in, or only that it is an hour. */
const HALVES: [string, (h: number) => number][] = [
  [String.raw`a\.?\s?m\b`, (h) => h % 12],
  [String.raw`p\.?\s?m\b`, (h) => (h % 12) + 12],
  ['בבוקר|לפנות בוקר', (h) => h % 12],
  [String.raw`בצהריים|אחר הצהריים|אחה["'״׳]*צ|בערב`, (h) => (h % 12) + 12],
  // "11 at night" is 23:00, "2 at night" is 02:00.
  ['בלילה', (h) => (h % 12 >= 6 ? (h % 12) + 12 : h % 12)],
  [String.raw`o['’]?\s?clock\b|uhr\b|h(?:rs?|ours)?\b|heures?\b`, (h) => h % 24],
];
const TIME = new RegExp(
  [
    // An hour named as one: "ore 19", "בשעה 8", "a las 9".
    String.raw`(?<=(?<named>(?<!\p{L})(?:ore|alle|um|a las|as|בשעה|שעה)[\s:]*)?)`,
    String.raw`(?<!\d|\d[.:])(?<hour>\d{1,2})`,
    String.raw`(?:(?:(?<sep>[:.])|\s?h\s?)(?<minute>\d{2})(?!\d|\.\d)(?::\d{2}(?!\d))?)?`,
    `(?:\\s?(?:${HALVES.map(([words], i) => `(?<half${i}>${words})`).join('|')}))?`,
  ].join(''),
  'gu',
);

/** "3h 50m", "2 hours 15 minutes", "Duration: 3:50": how long, not when. */
const DURATION =
  /(?<!\d)\d{1,2}\s?h(?:rs?|ours?)?\s?\d{1,2}\s?m(?:ins?|inutes?)?\b|(?:duration|flight time|durata|duree|dauer|duracion|משך(?: ה?טיסה)?)[\s:]*\d{1,2}(?:[:.]\d{2}|\s?h(?:\s?\d{2})?)/g;
/** The rest of "14.05." or "14.05 - 17.05.2027" after its first numbers: a date, not 14:05. */
const DATE_GOES_ON = /^(?:\.(?!\d)|\s?[-–]\s?\d{1,2}\.\d{1,2}\.)/;

/** Clock times in a text with where they stand: "15:00", "9 h 30", "7-9 PM", "ore 19", "8 בערב". */
export function clockTimesIn(text: string): { time: string; index: number }[] {
  const q = plain(text).replace(DURATION, (t) => ' '.repeat(t.length));
  const out: { time: string; index: number }[] = [];
  const add = (index: number, h: number, m: number) => {
    if (h < 24 && m < 60)
      out.push({ time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, index });
  };
  for (const m of q.matchAll(TIME)) {
    const g = m.groups!;
    const half = HALVES.findIndex((_, i) => g[`half${i}`]);
    if (!g.minute && half < 0 && (!g.named || /^[\d:/]|^\.\d/.test(q.slice(m.index + m[0].length))))
      continue;
    // "1,450.00" and "14.05.2027": after a digit and a comma only a colon makes a time.
    if (g.sep !== ':' && /\d,$/.test(q.slice(Math.max(0, m.index - 2), m.index))) continue;
    const h = Number(g.hour);
    // "Reception open 24 h" is no time.
    if (h > 24 || (h === 24 && !g.minute)) continue;
    if (
      g.sep === '.' &&
      half < 0 &&
      !g.named &&
      Number(g.minute) >= 1 &&
      Number(g.minute) <= 12 &&
      DATE_GOES_ON.test(q.slice(m.index + m[0].length, m.index + m[0].length + 12))
    )
      continue;
    add(m.index, half < 0 ? h % 24 : HALVES[half]![1](h), Number(g.minute ?? 0));
  }
  // A range says AM or PM once: "7:30-9:30 PM" starts at 19:30 (or 07:30).
  for (const m of q.matchAll(
    /(?<!\d|\d[.,:])(\d{1,2})(?:[:.](\d{2}))?\s?(?:[-–—]|to|until)\s?\d{1,2}(?:[:.]\d{2})?\s?([ap])\.?\s?m\b/g,
  )) {
    const h = Number(m[1]);
    if (h > 12) continue;
    add(m.index, h % 12, Number(m[2] ?? 0));
    if (m[3] === 'p') add(m.index, (h % 12) + 12, Number(m[2] ?? 0));
  }
  // Airline tickets: "830A 1120P".
  for (const m of q.matchAll(/(?<!\d)(\d{1,2})(\d{2})([ap])\b/g))
    add(m.index, (Number(m[1]) % 12) + (m[3] === 'p' ? 12 : 0), Number(m[2]));
  for (const m of q.matchAll(/\b(noon|midnight)\b/g)) add(m.index, m[1] === 'noon' ? 12 : 0, 0);
  return out.sort((a, b) => a.index - b.index);
}

/** Clock times a text states, as "HH:mm". */
export const timesIn = (text: string) => new Set(clockTimesIn(text).map((t) => t.time));

/** Airline tickets print times without a separator: "TLV FCO 17NOV 0830 1120". */
export const printsBareTime = (text: string, time: string) =>
  new RegExp(`(^|\\D)${time.replace(':', '')}(\\D|$)`).test(text);

/** Currency codes, less the two that are also words in capitals ("ALL TAXES INCLUDED"). */
const CODES = new Set(Intl.supportedValuesOf('currency').filter((c) => c !== 'ALL' && c !== 'TOP'));
const DOLLARS = 'USD CAD AUD NZD SGD HKD MXN ARS CLP COP TWD BRL';
const SYMBOLS: [RegExp, string][] = [
  [/€|\beuros?\b|אירו|יורו/i, 'EUR'],
  [/£|\bpounds?\b|ליש["״']ט/i, 'GBP EGP'],
  [/₪|(?<!\p{L})ש["״']?ח(?!\p{L})|שקל|\bNIS\b|\bshekels?\b/iu, 'ILS'],
  [/(?<![a-z])US\s?\$/i, 'USD'],
  [/(?<![a-z])CA?\s?\$/i, 'CAD'],
  [/(?<![a-z])AU?\s?\$/i, 'AUD'],
  [/(?<![a-z])NZ\s?\$/i, 'NZD'],
  [/(?<![a-z])S\s?\$/i, 'SGD'],
  [/(?<![a-z])HK\s?\$/i, 'HKD'],
  [/(?<![a-z])R\s?\$/i, 'BRL'],
  [/(?<![a-z])MXN?\s?\$/i, 'MXN'],
  [/(?<![a-z])NT\s?\$/i, 'TWD'],
  [/(?<![a-z]\s?)\$|\bdollars?\b|דולר/i, DOLLARS],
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

interface StatedPrice {
  amount: number;
  /** Currencies written beside it; empty when none is. */
  currencies: Set<string>;
  /** What the text calls it: the total, or a part of it such as a tax or a deposit. */
  label: 'total' | 'part' | null;
}

const AMOUNT =
  /(?<![\d.,])(?:\d{1,3}(?:[ \u00a0\u202f'’]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)*)(?!\d)/g;
const PART_WORD = String.raw`tax(?:es)?|vat|iva|tva|mwst|deposit|fees?|discount|refund|caparra|acompte|anzahlung|מע["״']?מ|מקדמה|פיקדון|הנחה`;
const TOTAL_WORD = String.raw`(?<!sub[\s-]?)total[ei]?|gesamt\p{L}*|importe|montant|summa|totaal|סה["'״׳]*כ`;
const PART = new RegExp(`(?<!\\p{L})(?:${PART_WORD}|sub[\\s-]?total)(?!\\p{L})(?!\\s+incl)`, 'iu');
const TOTAL = new RegExp(`(?<!\\p{L})(?:${TOTAL_WORD})(?!\\p{L})(?!\\s+(?:${PART_WORD}))`, 'iu');
/** "€450.00 total", "EUR 38.00 VAT", but not "€450.00 tax included". */
const LABEL_AFTER = new RegExp(
  `^[^\\p{L}\\d\\n.,;]*(?:[A-Z]{3}(?!\\p{L})[^\\p{L}\\d\\n.,;]*)?(?:in\\s+)?(?:(?<total>${TOTAL_WORD})|(?<part>${PART_WORD}))(?!\\p{L})(?!\\s+incl)(?!\\s*:)`,
  'iu',
);
/** Currencies counted in thousandths: "KWD 45.500". */
const THOUSANDTHS = /KWD|BHD|OMR|JOD|TND/;

/**
 * The amounts a text gives as a price: "USD 1,450.00", "1.450,00 €" and "1 450 €" are all 1450.
 * Amounts beside a currency win over bare numbers ("Total for 2 guests: €450").
 */
export function pricesIn(text: string): StatedPrice[] {
  const found = [...text.matchAll(AMOUNT)].map((m) => {
    const raw = m[0].replace(/[\s\u00a0\u202f'’]/g, '');
    const end = m.index + m[0].length;
    // The word or sign touching it on each side, plus the digit itself ("R 450", "450:-").
    const before = /[^\d\s]{0,12}[^\S\n]?$/.exec(
      text.slice(Math.max(0, m.index - 14), m.index),
    )![0];
    const after = /^[^\S\n]?[^\d\s]{0,12}/.exec(text.slice(end, end + 14))![0];
    const left = currenciesIn(`${before}${raw[0]}`);
    const right = currenciesIn(`${raw.at(-1)}${after}`);
    // "$450 USD" names it twice, the second time exactly.
    const both = [...left].filter((c) => right.has(c));
    const cents = (THOUSANDTHS.test(before + after) ? /[.,](\d{1,3})$/ : /[.,](\d{1,2})$/).exec(
      raw,
    );
    const whole = (cents ? raw.slice(0, cents.index) : raw).replace(/\D/g, '');
    return {
      amount: Number(`${whole}.${cents?.[1] ?? 0}`),
      currencies: both.length ? new Set(both) : left.size ? left : right,
      index: m.index,
      end,
      cents: !!cents,
    };
  });
  // With no currency anywhere, cents tell a price from a booking number, a date or "2 guests".
  const isPrice = [
    (a: (typeof found)[number]) => a.currencies.size > 0,
    (a: (typeof found)[number]) => a.cents,
  ];
  const priced = found.filter(isPrice.find((is) => found.some(is)) ?? (() => true));
  // A word right after an amount is that amount's ("€450 total, €50 deposit"), not the next one's.
  // Unless it leads straight to the next: "Discount €50 Total €450".
  const after = priced.map((a, i) => {
    const next = priced[i + 1]?.index;
    const between = text.slice(a.end, Math.min(a.end + 40, next ?? Infinity));
    const label = LABEL_AFTER.exec(between);
    const rest = label && between.slice(label[0].length);
    const leadsOn = next !== undefined && next <= a.end + 40;
    return rest && leadsOn && /^(?:[^\p{L},;()=]|(?<!\p{L})[A-Z]{3}(?!\p{L}))*$/u.test(rest)
      ? null
      : label;
  });
  return priced.map((a, i) => {
    const from = i ? priced[i - 1]!.end + (after[i - 1]?.[0].length ?? 0) : 0;
    const before = text.slice(Math.max(from, a.index - 80), a.index);
    const own = after[i]?.groups;
    const label = TOTAL.test(before) || own?.total ? 'total' : null;
    return {
      amount: a.amount,
      currencies: a.currencies,
      label: label ?? (PART.test(before) || own?.part ? 'part' : null),
    };
  });
}
