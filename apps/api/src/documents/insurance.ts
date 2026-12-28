/**
 * Reads a travel insurance policy with rules only: nothing leaves the server. It takes a value only
 * where the document labels it, because a wrong emergency phone is worse than none; what it misses,
 * the person types or lets the AI read (`insuranceAi.ts`).
 */
import { datesIn } from '../bookings/parse/stated.js';

export interface InsuranceDetails {
  issuer: string | null;
  number: string | null;
  phone: string | null;
  /** "YYYY-MM-DD". */
  validFrom: string | null;
  validUntil: string | null;
  /** Fields read with a doubt: shown as "Check this". */
  toCheck: InsuranceField[];
}
export const INSURANCE_FIELDS = ['issuer', 'number', 'phone', 'validFrom', 'validUntil'] as const;
export type InsuranceField = (typeof INSURANCE_FIELDS)[number];

/** The trip the document is added to, "YYYY-MM-DD": it tells 3/4 from 4/3. */
export interface TripDates {
  startDate: string;
  endDate: string;
}

/** A document as rows of cells: a table's row, or a line of text as one cell. */
export type Rows = string[][];

/** Lines of plain text as rows: tabs and wide spaces separate cells. */
export const rowsOfText = (text: string): Rows =>
  text
    .split(/\r?\n/)
    .map((line) =>
      line
        .split(/\t|\s{3,}|\s\|\s/)
        .map((c) => c.trim())
        .filter(Boolean),
    )
    .filter((cells) => cells.length > 0);

const clean = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

/** Not a letter beside it, in any alphabet (`\b` only knows Latin ones). */
const word = (alternatives: string) =>
  new RegExp(String.raw`(?<!\p{L})(?:${alternatives})(?!\p{L})`, 'iu');

const NUMBER_LABEL = word(
  String.raw`(?:policy|certificate)\s*(?:number|num|no|nr|id|ref(?:erence)?|#)|policy\s?#|(?:מספר|מס['׳]?)\s*(?:ה?פוליסה|ה?תעודה)|פוליסה\s*(?:מספר|מס['׳]?)|(?<!\p{L}[^\p{L}\d]{0,3})פוליסה(?=\s*:)|(?:num[ée]ro|n[°ºo])\s*(?:de\s*)?(?:la\s*)?police|(?:n[úu]mero|n[°ºo]\.?)\s*(?:de\s*)?(?:p[óo]liza|ap[óo]lice)|(?:numero|n[°ºo]\.?)\s*(?:di\s*|della\s*)?polizza|(?:versicherungs|policen?)(?:schein)?-?(?:nummer|nr)`,
);
const ISSUER_LABEL = word(
  String.raw`(?:name of )?(?:the )?insurer|insurance (?:company|provider)|(?:underwritten|insured|issued) by|(?:שם\s*)?(?:ה?מבטח(?:ת)?|חברת ה?ביטוח)|assureur|aseguradora?|assicuratore|versicherer`,
);
const COVER = String.raw`(?:cover(?:age)?|insurance|policy)`;
const PERIOD_LABEL = word(
  String.raw`(?:period|dates?|term|duration) of (?:the )?${COVER}|${COVER} (?:period|dates?|term)|(?:valid|covered|insured|${COVER} is valid) from|valid(?:ity)?|תקופת ה?(?:ביטוח|פוליסה|כיסוי)|תאריכי ה?ביטוח|בתוקף|תוקף ה?(?:ביטוח|פוליסה)`,
);
/** Usually the same days as the cover, but a yearly policy's differ. */
const TRIP_LABEL = word(
  String.raw`(?:period|dates?|duration) of (?:the )?(?:travel|trip)|(?:travel|trip) (?:period|dates?)|תקופת ה?נסיעה|תאריכי ה?נסיעה`,
);
const START_LABEL = word(
  String.raw`(?:${COVER} )?(?:start(?:s|ing)?|commence(?:s|ment)?|inception|effective)(?: date)?(?: of ${COVER})?|valid from|date from|תחילת ה?(?:ביטוח|פוליסה|כיסוי)|תאריך (?:ה?תחלה|ה?התחלה|תחילה|תחילת ה?ביטוח)|מתאריך`,
);
const END_LABEL = word(
  String.raw`(?:${COVER} )?(?:end(?:s|ing)?|expir(?:y|es|ation)|termination)(?: date)?(?: of ${COVER})?|valid (?:un)?til(?:l)?|valid to|date to|(?:סיום|תום|סוף) ה?(?:ביטוח|פוליסה|כיסוי)|תאריך (?:ה?סיום|תום|סיום ה?ביטוח)|עד תאריך`,
);
/** Labels of other values: what follows one of these belongs to it. */
const OTHER_LABEL = word(
  String.raw`passport|id (?:number|no)|date of (?:birth|issue)|issue date|birth|phone|tel(?:ephone)?|e-?mail|fax|premium|name|address|destination|plan|policy ?holder|insured (?:person|party)|travell?ers?|adults?|תאריך|ת["״'׳]?\.?ז\.?|ת\.ז|זהות|דרכון|טלפון|פקס|שם|כתובת|יעד|פרמיה|לידה|הנפקה|מבוטח(?:ים)?`,
);
const LABELS = [
  NUMBER_LABEL,
  ISSUER_LABEL,
  PERIOD_LABEL,
  TRIP_LABEL,
  START_LABEL,
  END_LABEL,
  OTHER_LABEL,
] as const;
/** What a label can stand beside that makes its value another paper's or another policy's. */
const NOT_THIS = word(
  String.raw`previous|prior|old|expiring|renew(?:s|al)(?: of)?|replac(?:es|ed|ing)|master|reinsurance|passport|visa|card|quot(?:e|ation)|offer|cancel(?:lation)?|licen[cs]e|ה?קודמת|ה?קודם|מחליפה|דרכון|ויזה|כרטיס|ה?הצעה|הצעת מחיר|ביטול|רישיון`,
);

/** One added cover (winter sports, baggage): its dates aren't the policy's. */
const ADDED_COVER = word(
  String.raw`extension|add-?on|rider|(?:winter )?sports?|ski(?:ing)?|snowboard(?:ing)?|baggage|luggage|ה?הרחבה|הרחבת|ל?ה?ספורט|סקי|וסקי|ו?סנובורד|אתגרי|ה?כבודה|ה?הריון`,
);
const OF_THE_POLICY = word(`${COVER}|ה?ביטוח|ה?פוליסה`);
/** "valid if issued on 1/11/2026": the date of something else. */
const OTHER_DATE =
  /(?:(?<!\p{L})(?:issued|paid|signed|purchased|bought|printed) (?:on|by|before|at)|(?<!\p{L})(?:הונפק|שולמ|נרכש|נחתמ)\p{L}? ?ב?)(?!\p{L})/iu;
const UNTIL = /^(?:to|until|till|through|עד)(?!\p{L})/iu;
const A_DATE = /(?<!\d)\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}(?!\d)/;

/** The rows that can hold the policy's own dates. */
function withoutAddedCover(rows: Rows): Rows {
  /** What the row above was: an added cover's dates, its heading, or neither. */
  let above: 'dates' | 'heading' | null = null;
  return rows.filter((cells) => {
    const line = cells.join(' ');
    const dated = A_DATE.test(line);
    const label = line
      .split(A_DATE)[0]!
      .split(/[.;!?]\s/)
      .at(-1)!;
    const added =
      ADDED_COVER.test(label) ||
      (above === 'dates' && UNTIL.test(line)) ||
      (above === 'heading' && dated && !OF_THE_POLICY.test(label));
    above = added ? (dated ? 'dates' : 'heading') : null;
    return !added;
  });
}

const isLabel = (cell: string) => LABELS.some((l) => l.test(cell));

interface Value {
  text: string;
  /** Set apart from its label by a colon or a cell, not the next words of a sentence. */
  apart: boolean;
}

/**
 * Where the value of a label can stand, likeliest first: after it in its own cell, in the next cell,
 * or under it in the next row.
 */
function valuesOf(rows: Rows, label: RegExp): Value[] {
  const out: Value[] = [];
  rows.forEach((cells, r) =>
    cells.forEach((cell, c) => {
      const m = label.exec(cell);
      if (!m || NOT_THIS.test([...cells.slice(0, c), cell.slice(0, m.index)].join(' '))) return;
      const after = cell.slice(m.index + m[0].length);
      const rest = after.replace(/^[\s:.#\-–—)]+/, '');
      if (/[\p{L}\d]/u.test(rest)) {
        out.push({ text: rest, apart: /^\s*[:\-–—]/.test(after) });
        return;
      }
      const beside = cells[c + 1];
      if (beside && !isLabel(beside)) {
        out.push({ text: beside, apart: true });
        return;
      }
      const under = rows[r + 1];
      // A table's columns only line up when the row has them all.
      const value =
        under?.length === cells.length ? under[c] : cells.length === 1 ? under?.[0] : undefined;
      // "Policy holder: Noa" is the next label with its own value.
      if (value && !/^[^:\d]{2,40}:/.test(value)) out.push({ text: value, apart: true });
    }),
  );
  return out;
}

/** A period's first date, right after its label, and the "until" that leads to the second one. */
const SPREAD = new RegExp(
  String.raw`^(?:[^\p{L}\d]|(?<!\p{L})(?:for|the|period|between|from|starts?|מ|מיום|מתאריך|החל|בין)(?!\p{L}))*(${A_DATE.source})(?:[^\p{L}\d]*|.{0,60}?(?<!\p{L})(?:to|until|till|through|and|ו?עד)[^\p{L}\d]*)(${A_DATE.source})`,
  'iu',
);

/**
 * Periods spread over cells, or over two rows: "Period of insurance | from | 3/3/2027" and under it
 * "to | 9/3/2027".
 */
const spreadPeriods = (rows: Rows): string[] =>
  rows.flatMap((cells, r) => {
    const line = cells.join(' ');
    const m = PERIOD_LABEL.exec(line);
    if (!m || NOT_THIS.test(line.slice(0, m.index))) return [];
    const under = rows[r + 1]?.join(' ') ?? '';
    const rest = line.slice(m.index + m[0].length) + (UNTIL.test(under) ? ` ${under}` : '');
    const dates = SPREAD.exec(rest);
    return dates ? [`${dates[1]} ${dates[2]}`] : [];
  });

/** The part of a value before the next label in the same text. */
const upToLabel = (s: string) =>
  s.slice(
    0,
    Math.min(
      ...[NUMBER_LABEL, PERIOD_LABEL, TRIP_LABEL, START_LABEL, END_LABEL, OTHER_LABEL].map(
        (l) => l.exec(s)?.index ?? s.length,
      ),
    ),
  );

/** A value, and whether the document leaves no doubt about it. */
type Found = { value: string; sure: boolean } | null;
const firstOf = (values: string[]): Found =>
  values.length ? { value: values[0]!, sure: new Set(values).size === 1 } : null;

function policyNumber(rows: Rows): Found {
  return firstOf(
    valuesOf(rows, NUMBER_LABEL).flatMap(({ text }) => {
      if (NOT_THIS.test(text)) return [];
      const value = upToLabel(text).split(A_DATE)[0]!;
      // Letters, digits and separators; written in groups, each has three or more.
      const m = /^(?:is\s+)?([A-Z0-9][A-Z0-9/.-]*(?: (?=[A-Z/.-]*\d)[A-Z0-9/.-]{3,})*)/i.exec(
        value,
      );
      const found = m?.[1]!.replace(/[/.-]+$/, '');
      return found && found.length <= 40 && found.replace(/\D/g, '').length >= 4 ? [found] : [];
    }),
  );
}

const PHONE =
  /(?<![\d*#/.-])(?:(?:\+|00)\s?\d|\(?\d)[\d\s()./-]{5,20}\d(?!\d|[/.-]\d)|\*\d{3,5}(?!\d)/g;
const EMERGENCY = word(
  String.raw`emergenc(?:y|ies)|assistance|SOS|24\s*\/\s*7|24[\s-]*hours? (?:a day|line|hotline|helpline)|ה?חירום|24 שעות ביממה|(?:ב?מוקד )?ה?סיוע|מוקד (?:ה?רפואי|24 שעות)|notruf|urgences?|emergenza|emergencias?`,
);
/** Whose number it is instead, or what else the words around it speak of. */
const OTHER_PHONE = word(
  String.raw`fax|claims?|customer|sales|non-?emergency|office|complaints?|ombudsman|legal|roadside|breakdown|agent|broker|agency|emergency contacts?(?! (?:us|our|the))|notify|notified|next of kin|relatives?|family|spouse|parents?|within|before|prior|insured'?s?|policy ?holders?|members?|mobile|פקס|תביעות|תביעה|שירות|מכירות|סוכן|סוכנות|תלונות|פניות|משפטי(?:ת)?|דרכים|גרירה|ה?מבוטח|נייד|איש קשר|ל?בן משפחה|ל?בת זוג|ל?בן זוג|משפחה|קרוב|תוך|לפני`,
);
const OTHER_LINE_AFTER = new RegExp(
  `^[^\\p{L}\\d]*${word('fax|claims?|customer service|sales|פקס|ל?תביעות|מחלקת תביעות|שירות(?: לקוחות)?|מכירות').source}`,
  'iu',
);
/** The label of a number that isn't a phone, right before it. */
const OTHER_NUMBER =
  /(?:(?<!\p{L})(?:policy|member(?:ship)?|id|company|registration|reg|ref(?:erence)?|contract|licen[cs]e|passport|vat|case|ת["״'׳]?\.?ז|זהות|דרכון|ח["״]?פ|פוליסה|אסמכתא)(?!\p{L})|(?<!phone |telephone |contact )(?<!\p{L})(?:no|nr|מספר|מס['׳]?))[\s.:#-]*(?:number|num|no|nr|is)?[\s.:#-]*$/iu;
const PHONE_LABEL = word(
  String.raw`phone|tel(?:ephone)?|call|dial|whatsapp|טלפון|טל['׳]?|חיוג|להתקשר|t[ée]l[ée]phone|telefon[oe]?|בטלפון|מחו["״]?ל|מישראל`,
);

/** "972-3-7654321": an Israeli number for dialling from abroad, printed without its plus. */
const lacksPlus = (s: string) => /^972[\s-]?[2-9](?:[\s-]?\d){7,8}$/.test(s);

/** Israeli numbers have a known length: "+972-3-7654321 7 days a week" has a digit too many. */
function withoutNextWords(s: string): string {
  const m = /^\+?972[\s-]?(?:[57](?:[\s-]?\d){8}|[23489](?:[\s-]?\d){7})(?=\s\d)/.exec(s);
  return m ? m[0] : s;
}

const isPhone = (s: string) => {
  const digits = s.replace(/\D/g, '');
  if (lacksPlus(s)) return true;
  if (s.startsWith('*')) return true;
  if (digits.length < 8 || digits.length > 15) return false;
  // Dates, one or two of them ("01/03/2027 - 09").
  if (A_DATE.test(s) && !/^(?:\+|0\d{1,2}-)/.test(s)) return false;
  // Dialled as written: from abroad, inside the country, or the American way.
  return (
    /^(?:\+|\(?0)/.test(s) ||
    /^1[\s.-]\(?\d{3}/.test(s) ||
    /^\(?\d{3}\)?[\s.-]\s?\d{3}[\s.-]\d{4}$/.test(s)
  );
};

/** Phone numbers in a text, each with the words that say whose it is. */
export function phonesIn(line: string): { phone: string; before: string; after: string }[] {
  const found = [...line.matchAll(PHONE)].filter((m) => isPhone(withoutNextWords(m[0].trim())));
  let label = '';
  return found.map((m, i) => {
    const prev = found[i - 1];
    const start = prev ? prev.index + prev[0].length : 0;
    // "(claims)" after a number belongs to that one.
    const between = line.slice(start, m.index).replace(prev ? /^\s*\([^)]*\)/ : '', '');
    // "Emergency: 1-800-555-0143 or +1 202 555 0143": one label for both.
    if (!prev || !/^[\s,/;]*(?:or|and|או)?[\s,/;]*$/iu.test(between))
      label = between.split(/[.;!?]\s+(?=\p{Lu}|[א-ת])/u).at(-1)!;
    const end = m.index + m[0].length;
    const after = line.slice(end, found[i + 1]?.index).split(/[.;]\s|\s{2}/)[0]!;
    const phone = withoutNextWords(m[0].trim()).replace(/^\((?=[^)]*$)/, '');
    // Dialled from abroad, it works only with the plus.
    return { phone: lacksPlus(phone) ? `+${phone}` : phone, before: label, after };
  });
}

/** Do the words around a number say it is someone else's, or no phone at all? */
export const isOtherPhone = (before: string, after = '') =>
  OTHER_PHONE.test(before) ||
  OTHER_NUMBER.test(before) ||
  // Only a label counts after it: "(claims)", not the sentence's next words.
  OTHER_PHONE.test(/^\s*[(\-–]\s*([^)]*)/.exec(after)?.[1] ?? '') ||
  // Nothing before it: "03-1234567 claims".
  (!/\p{L}/u.test(before) && OTHER_LINE_AFTER.test(after));

/** The emergency line: a phone that the words right beside it, or its heading, call one. */
function emergencyPhone(rows: Rows): Found {
  const found: { phone: string; score: number }[] = [];
  let heading = '';
  for (const cells of rows) {
    const line = cells.join('  ');
    const phones = phonesIn(line);
    for (const { phone, before, after } of phones) {
      if (isOtherPhone(before, after)) continue;
      const own = EMERGENCY.test(before) || EMERGENCY.test(/^\s*\(([^)]*)/.exec(after)?.[1] ?? '');
      const under = EMERGENCY.test(heading) && !OTHER_PHONE.test(heading);
      // Under a heading a number needs to be called a phone, or to stand alone.
      if (!own && !(under && (PHONE_LABEL.test(before) || !/\p{L}{2}/u.test(before)))) continue;
      const abroad = /^(?:\+|00)/.test(phone);
      found.push({
        phone,
        score: (own ? 2 : 1) + (abroad ? 2 : 0) - (phone.startsWith('*') ? 1 : 0),
      });
    }
    // The last line without a phone is what the ones after it are listed under.
    if (!phones.length) heading = line;
  }
  const best = Math.max(...found.map((f) => f.score));
  return firstOf(found.filter((f) => f.score === best).map((f) => f.phone));
}

type Order = 'day first' | 'month first';
const pad = (n: number | string) => String(n).padStart(2, '0');
const real = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso);
};

/** Dates with a year in a text, in order, reading "3/4/2027" one way. */
function isoDates(text: string, order: Order): string[] | null {
  let possible = true;
  const spelled = text.replace(
    /(?<!\d)(\d{1,2})\s?([./-])\s?(\d{1,2})\s?\2\s?(20\d{2}|\d{2})(?!\d)/g,
    (_, a: string, _sep, b: string, y: string) => {
      const [day, month] = order === 'day first' ? [a, b] : [b, a];
      const iso = `${y.length === 2 ? `20${y}` : y}-${pad(month)}-${pad(day)}`;
      possible &&= real(iso);
      return ` ${iso} `;
    },
  );
  if (!possible) return null;
  const all = datesIn(spelled);
  return all
    .flatMap((d, i) => {
      // "26 Dec - 1 Jan 2027": the year is on the second one.
      const next = all.slice(i + 1).find((n) => n.year);
      const year = d.year ?? (next && next.year! - (d.month > next.month ? 1 : 0));
      const iso = year ? `${year}-${pad(d.month)}-${pad(d.day)}` : '';
      return iso && real(iso) ? [iso] : [];
    })
    .filter((iso, i, list) => list.indexOf(iso) === i);
}

interface Period {
  from: string | null;
  until: string | null;
  /** The document says it once, or the same each time. */
  sure: boolean;
}

/** Null when a date can't be read in this order. */
function period(document: Rows, order: Order): Period | null {
  const rows = withoutAddedCover(document);
  const datesOf = (label: RegExp, length: number) =>
    valuesOf(rows, label)
      .filter(({ text }) => !OTHER_DATE.test(text.split(/\d/)[0]!))
      .map(({ text }) => isoDates(text.slice(0, length), order));
  /** Null when one of them can't be read; a text without two dates is no range. */
  const toRanges = (dates: (string[] | null)[]) =>
    dates.includes(null)
      ? null
      : dates.flatMap((d) => (d!.length >= 2 ? [d!.slice(0, 2).sort().join(' ')] : []));
  const ranges = (label: RegExp) => toRanges(datesOf(label, 90));
  const range = (found: Found, sure = true) => {
    const [from, until] = found!.value.split(' ');
    return { from: from!, until: until!, sure: sure && found!.sure };
  };
  const labelled = ranges(PERIOD_LABEL);
  if (labelled === null) return null;
  const cover = labelled.length
    ? labelled
    : toRanges(spreadPeriods(rows).map((text) => isoDates(text, order)));
  if (cover === null) return null;
  if (cover.length) return range(firstOf(cover));
  const starts = datesOf(START_LABEL, 60);
  const ends = datesOf(END_LABEL, 60);
  if (starts.includes(null) || ends.includes(null)) return null;
  const from = firstOf(starts.flatMap((d) => d!.slice(0, 1)));
  const until = firstOf(ends.flatMap((d) => d!.slice(0, 1)));
  if (from || until)
    return {
      from: from?.value ?? null,
      until: until?.value ?? null,
      sure: (from?.sure ?? true) && (until?.sure ?? true),
    };
  const trip = ranges(TRIP_LABEL);
  if (trip === null) return null;
  return trip.length ? range(firstOf(trip), false) : { from: null, until: null, sure: true };
}

const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** When it is valid; `sure` is off too when the order of day and month stays open. */
function validity(rows: Rows, trip: TripDates | null): Period {
  const read = (['day first', 'month first'] as const)
    .map((order) => period(rows, order))
    .filter((p) => p !== null)
    .filter((p) => !p.from || !p.until || p.from <= p.until);
  const [a, b] = read;
  if (!a) return { from: null, until: null, sure: true };
  if (!b || (a.from === b.from && a.until === b.until)) return a;
  if (!trip) return { ...a, sure: false };
  const meets = (p: Period) =>
    (!p.from || p.from <= trip.endDate) && (!p.until || p.until >= trip.startDate);
  if (meets(a) !== meets(b)) return meets(a) ? a : b;
  const apart = (p: Period) =>
    (p.from ? days(p.from, trip.startDate) : 0) + (p.until ? days(p.until, trip.endDate) : 0);
  return { ...(apart(b) < apart(a) ? b : a), sure: false };
}

/** Insurers people here travel with, as their papers write them. Words that also mean something else need company. */
const KNOWN: [RegExp, string][] = [
  [/passport\s?card|פספורט\s?כארד|פספורטכארד/i, 'PassportCard'],
  [/david\s?shield|דיו?ויד\s?שילד/i, 'DavidShield'],
  [/הראל (?:חברה ל)?ביטוח|harel insurance/i, 'הראל'],
  [/מגדל (?:חברה ל)?ביטוח|migdal insurance/i, 'מגדל'],
  [/ה?פניקס (?:ה?ישראלי|חברה ל?ביטוח|ביטוח)/, 'הפניקס'],
  [/כלל (?:חברה ל)?ביטוח|clal insurance/i, 'כלל ביטוח'],
  [/מנורה מבטחים|menora mivtachim/i, 'מנורה מבטחים'],
  [/איילון (?:חברה ל)?ביטוח|ayalon insurance/i, 'איילון'],
  [/הכשרה (?:חברה ל)?ביטוח/, 'הכשרה'],
  [/שלמה (?:חברה ל)?ביטוח/, 'שלמה ביטוח'],
  [/world\s?nomads/i, 'World Nomads'],
  [/safety\s?wing/i, 'SafetyWing'],
  [/travel guard/i, 'Travel Guard'],
  [/heymondo/i, 'Heymondo'],
  [/cover-?\s?more/i, 'Cover-More'],
  [/hanse\s?merkur/i, 'HanseMerkur'],
  [/europ assistance/i, 'Europ Assistance'],
  [/(?<!\p{L})allianz(?!\p{L})/iu, 'Allianz'],
  [/(?<!\p{L})AXA(?!\p{L})/u, 'AXA'],
  [/(?<!\p{L})AIG(?!\p{L})/u, 'AIG'],
  [/(?<!\p{L})generali(?!\p{L})/iu, 'Generali'],
];

const COMPANY = word(
  String.raw`insurance|assurance|insurers?|cover|mutual|underwriting|ltd|limited|inc|plc|gmbh|ag|s\.?a|seguros|assurances?|assicurazioni|versicherung(?:en)?|ל?ביטוח|בע["״]מ`,
);

/** The labelled insurer, else the known one named first; under the name people know it by. */
function insurer(rows: Rows): Found {
  const known = (text: string) =>
    KNOWN.map(([re, name]) => ({ name, at: text.search(re) }))
      .filter((k) => k.at >= 0)
      .sort((a, b) => a.at - b.at)
      .map((k) => k.name);
  const named = known(rows.map((r) => r.join(' ')).join('\n'));
  const labelled = valuesOf(rows, ISSUER_LABEL).flatMap(({ text, apart }) => {
    const brand = known(text)[0];
    if (brand) return [{ value: brand, sure: true }];
    const name = upToLabel(text)
      .split(
        /[,;(]|\.\s|\s-\s| (?:registered|authori[sz]ed|a company|whose|and|on behalf)(?!\p{L})/iu,
      )[0]!
      .replace(/[\s.:]+$/, '');
    // "The company named in the Schedule", "כמפורט בדף פרטי הביטוח": it points elsewhere.
    if (/^(?:the |as |see |your |כ?מפורט|כ?אמור|ראה|לפי)/iu.test(name)) return [];
    if (name.length < 2 || name.length > 80 || !/^\p{Lu}|^[א-ת]/u.test(name) || /\d{3}/.test(name))
      return [];
    // "חברת ביטוח": the kind of company, not its name.
    if (!/\p{L}{2}/u.test(name.replace(new RegExp(COMPANY, 'giu'), ''))) return [];
    const company = COMPANY.test(name);
    return company || apart ? [{ value: name, sure: company }] : [];
  });
  const best = labelled.find((l) => l.sure);
  if (best) return best;
  if (named[0]) return firstOf(named);
  if (labelled[0]) return labelled[0];
  // "כל־דרך חברה לביטוח בע״מ" is a name on its own.
  for (const cell of rows.flat()) {
    const m = /^([\p{L}־ -]{2,30} חברה לביטוח)(?!\p{L})/u.exec(cell);
    // "אינה חברה לביטוח": a sentence, not a name.
    if (m && !/(?<!\p{L})(?:אינה|אינו|היא|הינה|כל|של|או)\s/u.test(m[1]!))
      return { value: m[1]!, sure: true };
  }
  return null;
}

/** What the document says of itself; a field it doesn't clearly state is null. */
export function readInsurance(document: Rows, trip: TripDates | null = null): InsuranceDetails {
  const rows = document.map((r) => r.map(clean).filter(Boolean)).filter((r) => r.length > 0);
  const found = {
    issuer: insurer(rows),
    number: policyNumber(rows),
    phone: emergencyPhone(rows),
  };
  const valid = validity(rows, trip);
  const toCheck: InsuranceField[] = (['issuer', 'number', 'phone'] as const).filter(
    (f) => found[f] && !found[f].sure,
  );
  if (!valid.sure) {
    if (valid.from) toCheck.push('validFrom');
    if (valid.until) toCheck.push('validUntil');
  }
  return {
    issuer: found.issuer?.value ?? null,
    number: found.number?.value ?? null,
    phone: found.phone?.value ?? null,
    validFrom: valid.from,
    validUntil: valid.until,
    toCheck,
  };
}
