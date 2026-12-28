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
export type InsuranceField = 'issuer' | 'number' | 'phone' | 'validFrom' | 'validUntil';
export const INSURANCE_FIELDS = ['issuer', 'number', 'phone', 'validFrom', 'validUntil'] as const;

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
  String.raw`(?:policy|certificate|contract)\s*(?:number|num|no|nr|id|ref(?:erence)?|#)|policy\s?#|(?:מספר|מס['׳]?)\s*(?:ה?פוליסה|ה?תעודה)|פוליסה\s*(?:מספר|מס['׳]?)|(?:num[ée]ro|n[°ºo])\s*(?:de\s*)?(?:la\s*)?(?:police|contrat)|(?:n[úu]mero|n[°ºo]\.?)\s*(?:de\s*)?(?:p[óo]liza|ap[óo]lice)|(?:numero|n[°ºo]\.?)\s*(?:di\s*|della\s*)?polizza|(?:versicherungs|policen?)(?:schein)?-?(?:nummer|nr)`,
);
const ISSUER_LABEL = word(
  String.raw`(?:name of )?(?:the )?insurer|insurance (?:company|provider)|(?:underwritten|insured|issued) by|(?:שם\s*)?(?:ה?מבטח(?:ת)?|חברת ה?ביטוח)|assureur|aseguradora?|assicuratore|versicherer`,
);
const PERIOD_LABEL = word(
  String.raw`(?:period|dates?|term|duration) of (?:the )?(?:insurance|cover(?:age)?|policy|travel|trip)|(?:policy|cover(?:age)?|insurance|travel|trip) (?:period|dates?|term)|(?:valid|cover(?:age|ed)?|insured)(?: (?:is|dates?))? from|valid(?:ity)?|תקופת ה?(?:ביטוח|נסיעה|פוליסה|כיסוי)|תאריכי ה?(?:ביטוח|נסיעה)|בתוקף|תוקף ה?(?:ביטוח|פוליסה)`,
);
const START_LABEL = word(
  String.raw`(?:policy |cover(?:age)? |insurance |trip |travel )?(?:start(?:s|ing)?|commence(?:s|ment)?|inception|effective|departure)(?: date)?(?: of (?:cover(?:age)?|insurance|policy|trip))?|valid from|date from|תחילת ה?(?:ביטוח|פוליסה|כיסוי|נסיעה)|תאריך (?:ה?תחלה|ה?התחלה|תחילה|תחילת ה?(?:ביטוח|נסיעה)|ה?יציאה)|מתאריך`,
);
const END_LABEL = word(
  String.raw`(?:policy |cover(?:age)? |insurance |trip |travel )?(?:end(?:s|ing)?|expir(?:y|es|ation)|termination|return)(?: date)?(?: of (?:cover(?:age)?|insurance|policy|trip))?|valid (?:un)?til(?:l)?|valid to|date to|(?:סיום|תום|סוף) ה?(?:ביטוח|פוליסה|כיסוי|נסיעה)|תאריך (?:ה?סיום|תום|סיום ה?(?:ביטוח|נסיעה)|ה?חזרה)|עד תאריך`,
);
/** Labels of other values: what follows one of these belongs to it. */
const OTHER_LABEL = word(
  String.raw`passport|id (?:number|no)|date of (?:birth|issue)|issue date|birth|phone|tel(?:ephone)?|e-?mail|fax|premium|name|address|destination|plan|תאריך|ת["״'׳]?\.?ז\.?|ת\.ז|זהות|דרכון|טלפון|פקס|שם|כתובת|יעד|פרמיה|לידה|הנפקה`,
);
const LABELS = [
  NUMBER_LABEL,
  ISSUER_LABEL,
  PERIOD_LABEL,
  START_LABEL,
  END_LABEL,
  OTHER_LABEL,
] as const;

const isLabel = (cell: string) => LABELS.some((l) => l.test(cell));

/**
 * Where the value of a label can stand, likeliest first: after it in its own cell, in the next cell,
 * or under it in the next row.
 */
function valuesOf(rows: Rows, label: RegExp): string[] {
  const out: string[] = [];
  rows.forEach((cells, r) =>
    cells.forEach((cell, c) => {
      const m = label.exec(cell);
      if (!m) return;
      const rest = cell.slice(m.index + m[0].length).replace(/^[\s:.#\-–—)]+/, '');
      if (/[\p{L}\d]/u.test(rest)) {
        out.push(rest);
        return;
      }
      const beside = cells[c + 1];
      if (beside && !isLabel(beside)) {
        out.push(beside);
        return;
      }
      const under = rows[r + 1];
      if (!under) return;
      // A table's columns only line up when the row has them all.
      if (under.length === cells.length) out.push(under[c]!);
      else if (cells.length === 1) out.push(under[0]!);
    }),
  );
  return out;
}

/** The part of a value before the next label in the same text. */
const upToLabel = (s: string) =>
  s.slice(
    0,
    Math.min(
      ...[NUMBER_LABEL, PERIOD_LABEL, START_LABEL, END_LABEL, OTHER_LABEL].map(
        (l) => l.exec(s)?.index ?? s.length,
      ),
    ),
  );

function policyNumber(rows: Rows): string | null {
  for (const value of valuesOf(rows, NUMBER_LABEL)) {
    // Letters, digits and separators, four digits or more; a date isn't one.
    const m = /^(?:is\s+)?([A-Z0-9][A-Z0-9/.-]*(?: ?[A-Z0-9/.-]*\d[A-Z0-9/.-]*)*)/i.exec(
      upToLabel(value),
    );
    const found = m?.[1]!.replace(/[/.-]+$/, '');
    if (!found || found.length > 40 || found.replace(/\D/g, '').length < 4) continue;
    if (/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(found)) continue;
    return found;
  }
  return null;
}

const PHONE =
  /(?<![\d*#/.-])(?:(?:\+|00)\s?\d|\(?\d)[\d\s()./-]{5,20}\d(?!\d|[/.-]\d)|\*\d{3,5}(?!\d)/g;
const EMERGENCY = word(
  String.raw`emergenc(?:y|ies)|24\s*(?:hours?|hrs?|\/\s*7|-?\s*hour)|assistance|hotline|SOS|ה?חירום|24\s*שעות|מוקד(?:\s*ה?(?:סיוע|רפואי))?|סיוע|notruf|urgences?|emergenza|emergencias?`,
);
const OTHER_PHONE = word(
  String.raw`fax|claims?|customer (?:service|care)|sales|non-?emergency|office|פקס|תביעות|שירות (?:ה)?לקוחות|מכירות|סוכן|agent|broker|insured'?s?|policy ?holder|ה?מבוטח|נייד`,
);
const PHONE_LABEL = word(
  String.raw`phone|tel(?:ephone)?|call|dial|whatsapp|טלפון|טל['׳]?|חיוג|להתקשר|t[ée]l[ée]phone|telefon[oe]?|מחו["״]?ל|מישראל`,
);

const isPhone = (s: string) => {
  const digits = s.replace(/\D/g, '');
  if (s.startsWith('*')) return true;
  if (digits.length < 8 || digits.length > 15) return false;
  // Dates, one or two of them ("01/03/2027 - 09").
  if (/\d{1,4}[/.]\d{1,2}[/.]\d{2,4}|^\d{4}-\d{2}-\d{2}/.test(s)) return false;
  // Dialled as written: from abroad, inside the country, or the American way.
  return (
    /^(?:\+|\(?0)/.test(s) ||
    /^1[\s.-]\(?\d{3}/.test(s) ||
    /^\(?\d{3}\)?[\s.-]\s?\d{3}[\s.-]\d{4}$/.test(s)
  );
};

/** The emergency line: a phone that the words right before it, or its heading, call one. */
function emergencyPhone(rows: Rows): { phone: string; sure: boolean } | null {
  const found: { phone: string; score: number }[] = [];
  let heading = '';
  for (const cells of rows) {
    const line = cells.join('  ');
    const phones = [...line.matchAll(PHONE)].filter((m) => isPhone(m[0].trim()));
    let from = 0;
    for (const m of phones) {
      const before = line.slice(from, m.index);
      from = m.index + m[0].length;
      const phone = m[0].trim().replace(/^\((?=[^)]*$)/, '');
      if (OTHER_PHONE.test(before)) continue;
      const own = EMERGENCY.test(before);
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
    if (!phones.length || EMERGENCY.test(line.slice(0, phones[0]!.index))) heading = line;
  }
  const best = Math.max(...found.map((f) => f.score));
  const top = [...new Set(found.filter((f) => f.score === best).map((f) => f.phone))];
  return top.length ? { phone: top[0]!, sure: top.length === 1 } : null;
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
}

function period(rows: Rows, order: Order): Period | null {
  const first = (label: RegExp) => {
    for (const value of valuesOf(rows, label)) {
      const dates = isoDates(value.slice(0, 60), order);
      if (dates === null) return null;
      if (dates[0]) return dates[0];
    }
    return undefined;
  };
  for (const value of valuesOf(rows, PERIOD_LABEL)) {
    const dates = isoDates(value.slice(0, 90), order);
    if (dates === null) return null;
    if (dates.length >= 2) {
      const [from, until] = dates.slice(0, 2).sort();
      return { from: from!, until: until! };
    }
  }
  const from = first(START_LABEL);
  const until = first(END_LABEL);
  if (from === null || until === null) return null;
  return { from: from ?? null, until: until ?? null };
}

/** When it is valid, and whether the document leaves the order of day and month open. */
function validity(rows: Rows, trip: TripDates | null): Period & { sure: boolean } {
  const read = (['day first', 'month first'] as const)
    .map((order) => period(rows, order))
    .filter((p) => p !== null)
    .filter((p) => !p.from || !p.until || p.from <= p.until);
  const [a, b] = read;
  if (!a) return { from: null, until: null, sure: true };
  if (!b || (a.from === b.from && a.until === b.until)) return { ...a, sure: true };
  const meets = (p: Period) =>
    !!trip && (!p.from || p.from <= trip.endDate) && (!p.until || p.until >= trip.startDate);
  if (meets(a) !== meets(b)) return { ...(meets(a) ? a : b), sure: true };
  return { ...a, sure: false };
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

/** The labelled insurer, else the known one named first; under the name people know it by. */
function insurer(rows: Rows): { issuer: string; sure: boolean } | null {
  const known = (text: string) =>
    KNOWN.map(([re, name]) => ({ name, at: text.search(re) }))
      .filter((k) => k.at >= 0)
      .sort((a, b) => a.at - b.at);
  for (const value of valuesOf(rows, ISSUER_LABEL)) {
    const named = known(value)[0];
    if (named) return { issuer: named.name, sure: true };
    const name = upToLabel(value)
      .split(
        /[,;(]|\.\s|\s-\s| (?:registered|authori[sz]ed|a company|whose|and|on behalf)(?!\p{L})/iu,
      )[0]!
      .replace(/[\s.:]+$/, '');
    if (
      name.length >= 2 &&
      name.length <= 80 &&
      /^\p{Lu}|^[א-ת]/u.test(name) &&
      !/\d{3}/.test(name)
    )
      return { issuer: name, sure: true };
  }
  // "כל־דרך חברה לביטוח בע״מ" is a name on its own.
  for (const cell of rows.flat()) {
    const m = /^([\p{L}־ -]{2,30} חברה לביטוח)(?!\p{L})/u.exec(cell);
    if (m && !known(m[1]!).length) return { issuer: m[1]!, sure: true };
  }
  const all = known(rows.map((r) => r.join(' ')).join('\n'));
  return all[0] ? { issuer: all[0].name, sure: all.length === 1 } : null;
}

/** What the document says of itself; a field it doesn't clearly state is null. */
export function readInsurance(document: Rows, trip: TripDates | null = null): InsuranceDetails {
  const rows = document.map((r) => r.map(clean).filter(Boolean)).filter((r) => r.length > 0);
  const issuer = insurer(rows);
  const phone = emergencyPhone(rows);
  const valid = validity(rows, trip);
  const toCheck: InsuranceField[] = [];
  if (issuer && !issuer.sure) toCheck.push('issuer');
  if (phone && !phone.sure) toCheck.push('phone');
  if (!valid.sure) {
    if (valid.from) toCheck.push('validFrom');
    if (valid.until) toCheck.push('validUntil');
  }
  return {
    issuer: issuer?.issuer ?? null,
    number: policyNumber(rows),
    phone: phone?.phone ?? null,
    validFrom: valid.from,
    validUntil: valid.until,
    toCheck,
  };
}
