/**
 * Car rental vouchers: when and where the car is collected and returned, from blocks ("Pick Up: …",
 * then "Location:" and "Address:"), forms ("PickUp date:"), or two columns of values without labels.
 */
import { clockTimesIn, datesIn, plain, type StatedDate } from './stated.js';

export interface CarEnd {
  at: string | null;
  place: string | null;
  address: string | null;
}
export interface CarVoucher {
  pickUp: CarEnd;
  dropOff: CarEnd;
}

type Side = keyof CarVoucher;
interface Raw {
  date?: string;
  time?: string;
  place?: string;
  address?: string;
}

const SIDES: [Side, RegExp][] = [
  ['pickUp', /^(?:pick[\s-]?up|collection)\b|(?:^|\s)(?:איסוף|לקיחה|קבלת הרכב)(?=\s|$)/i],
  ['dropOff', /^(?:drop[\s-]?off|return)\b|(?:^|\s)(?:החזרה|החזרת הרכב)(?=\s|$)/i],
];
/** What is left of a label once its side is taken off, by the kind of value it holds. */
const KINDS: [keyof Raw | 'when' | 'skip', RegExp][] = [
  ['skip', /instructions?|fee|polic|phone|hours|charge|country/i],
  ['address', /address|כתובת/i],
  ['when', /date.*time|תאריך.*שעה/i],
  ['date', /date|day|תאריך/i],
  ['time', /time|hour\b|שעה|שעת/i],
  ['place', /location|station|branch|city|office|place|desk|point|תחנת|סניף|מקום/i],
];
const HEADING = /^(?:location|details|information|פרטים)?$/i;
/** Labels without a side that belong to the block they are in. */
const IN_BLOCK =
  /^(?:(?:rental )?(?:location|station|branch)|address|date|time|date (?:and|&) time|תחנה|סניף|כתובת|תאריך|שעה)$/i;
/** How far under its heading a block's labels can be. */
const BLOCK_LINES = 9;

/** What else stands in a block; any other label ends it. */
const BESIDE = /^(?:tel|phone|telephone|flight|rental days|(?:operating|opening) hours|טלפון)\b/i;
const ENDS_BLOCK = /\?|\b(?:customer|contact|help|support|supplier|price|total)\b|שירות לקוחות/i;

const timeOf = (text: string): string | undefined => clockTimesIn(plain(text))[0]?.time;
const CLOCK = /(?<![\d:.])(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])/g;

const iso = (d: StatedDate) =>
  `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;

/** Every way to read the first date in the text: "9/8/2028" is 9 August or, in the US, 8 September. */
function readings(text: string): StatedDate[] {
  const all = datesIn(text).filter((d) => d.year);
  const first = all.filter((d) => d.index === all[0]?.index);
  const onDay = first.filter((d) =>
    d.weekdays.includes(new Date(`${iso(d)}T00:00:00Z`).getUTCDay()),
  );
  return onDay.length ? onDay : first;
}

const NUMERIC = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/;
const dayFirst = (text: string) => (d: StatedDate) => Number(NUMERIC.exec(text)?.[1]) === d.day;

/**
 * The two dates, written the same way: "9/8/2028" beside "9/26/2028" is 8 September. When both ways
 * are possible the day comes first (in the US, which writes AM and PM, the month), unless only the
 * other order puts the return after the pick-up.
 */
function readDates(
  from: string | undefined,
  to: string | undefined,
  us: boolean,
): [string?, string?] {
  const [a, b] = [readings(from ?? ''), readings(to ?? '')];
  const pick = (options: StatedDate[], text: string, first: boolean) =>
    options.length > 1 ? options.find((d) => dayFirst(text)(d) === first) : options[0];
  const only = (options: StatedDate[], text: string) =>
    options.length === 1 && NUMERIC.test(text) ? dayFirst(text)(options[0]!) : undefined;
  const pair = (first: boolean) =>
    [pick(a, from ?? '', first), pick(b, to ?? '', first)].map((d) => d && iso(d)) as [
      string?,
      string?,
    ];
  const known = only(a, from ?? '') ?? only(b, to ?? '');
  if (known !== undefined) return pair(known);
  const usual = pair(!us);
  const other = pair(us);
  const inOrder = ([x, y]: [string?, string?]) => !x || !y || x <= y;
  return !inOrder(usual) && inOrder(other) ? other : usual;
}

/** Where the date starts once the weekday before it is passed: "Thursday, 05/03/28" → 10. */
const dayStart = (value: string) => /^(?:\p{L}+[.,]*\s+)?/u.exec(value)![0].length;

const isLabel = (line: string) => /^[^:]{0,60}:(?!\d)|:$/.test(line);

/** Labelled values for each side. */
function labelledEnds(lines: string[]): Record<Side, Raw> {
  const out: Record<Side, Raw> = { pickUp: {}, dropOff: {} };
  let block: { side: Side; until: number } | null = null;
  lines.forEach((line, i) => {
    const m = /^([^:]{2,60}?)\s*:(?!\d)\s*(.*)$/.exec(line);
    const label = (m?.[1] ?? line).replace(/^[*•\s-]+/, '').trim();
    const next = lines[i + 1];
    const value = m ? m[2] || (next && !isLabel(next) ? next : '') : '';
    const [side, words] = SIDES.find(([, re]) => re.test(label)) ?? [];
    let to: Side;
    let rest = label;
    if (side && words) {
      to = side;
      rest = label.replace(words, ' ').trim();
      // "Pick-up instructions", "Return your car clean" and the like are no heading.
      if (!m && !HEADING.test(rest)) return;
      // "Drop-off: Rome Airport, 18 May" says it all: what follows is something else.
      const opens = HEADING.test(rest) && (!m?.[2] || datesIn(m[2])[0]?.index === dayStart(m[2]));
      block = opens ? { side, until: i + BLOCK_LINES } : null;
      if (!m) return;
    } else {
      if (ENDS_BLOCK.test(label) || (m && !IN_BLOCK.test(label) && !BESIDE.test(label)))
        block = null;
      if (!m || !block || i > block.until || !IN_BLOCK.test(label)) return;
      to = block.side;
    }
    if (!value) return;
    const raw = out[to];
    // A bare "Pick Up:" line holds the day and the hour; its place is read elsewhere.
    const kind = rest ? KINDS.find(([, re]) => re.test(rest))?.[0] : 'when';
    if (!kind || kind === 'skip') return;
    if (kind === 'when' || kind === 'date') {
      if (datesIn(value).some((d) => d.year)) raw.date ??= value;
      if (raw.date === value || kind === 'when') raw.time ??= timeOf(value);
      // "Pick-up date: Fri, 14 May 2027", and the hour alone on the next line.
      const below = lines[m![2] ? i + 1 : i + 2] ?? '';
      if (raw.date === value && /^\d{1,2}(?:[:.]\d{2})?(?:\s?[ap]\.?m\.?)?$/i.test(below))
        raw.time ??= timeOf(below);
    } else if (kind === 'time') raw.time ??= timeOf(value);
    else if (kind === 'place') {
      if (/\p{L}{2}/u.test(value) && !datesIn(value).length) raw.place ??= value;
    } else if (raw.address === undefined) {
      // "Musterweg 18" / "Sampleville" / "Austria" / "6020", up to the next label.
      const more: string[] = [];
      if (m![2])
        for (const l of lines.slice(i + 1, i + 5)) {
          if (isLabel(l) || l.length > 40 || SIDES.some(([, re]) => re.test(l))) break;
          more.push(l);
        }
      const ends = more.length < 4 && isLabel(lines[i + 1 + more.length] ?? '');
      raw.address = [value, ...(ends ? more : [])].join(', ').replace(/,\s*,/g, ',');
    }
  });
  return out;
}

/** "BARI AP BARI AP" → "BARI AP": a row whose two columns say the same. */
function doubled(line: string): string | null {
  const half = line.slice(0, Math.floor(line.length / 2)).trim();
  return line === `${half} ${half}` ? half : null;
}

/**
 * The values of a form whose labels are only in its picture: a row with two dates, the pick-up and
 * the return, then a row that has their times, under the station written in both columns.
 */
function columnEnds(lines: string[]): Record<Side, Raw> | null {
  for (const [i, line] of lines.entries()) {
    const dates = /^(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})$/.exec(line);
    const times = lines[i + 1]?.match(CLOCK);
    if (!dates || times?.length !== 2) continue;
    const places = lines
      .slice(Math.max(0, i - 6), i)
      .map(doubled)
      .filter((p) => p !== null && /\p{L}{3}/u.test(p));
    const place = places.find((p) => /\b(?:AP|APT|airport|station)\b/i.test(p!)) ?? places[0];
    const end = (n: 0 | 1): Raw => ({
      date: dates[n + 1],
      time: timeOf(times[n]!),
      ...(place && { place }),
    });
    return { pickUp: end(0), dropOff: end(1) };
  }
  return null;
}

export function readCarVoucher(text: string): CarVoucher {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const labelled = labelledEnds(lines);
  const raw =
    labelled.pickUp.date || labelled.dropOff.date ? labelled : (columnEnds(lines) ?? labelled);
  const [from, to] = readDates(raw.pickUp.date, raw.dropOff.date, /\d\s?[ap]\.?m\b/i.test(text));
  const end = (r: Raw, date: string | undefined): CarEnd => ({
    at: date ? `${date}${r.time ? `T${r.time}` : ''}` : null,
    place: r.place?.slice(0, 80) ?? null,
    address: r.address?.slice(0, 200) ?? null,
  });
  return { pickUp: end(raw.pickUp, from), dropOff: end(raw.dropOff, to) };
}

const COMPANIES = /\b(Hertz|Avis|Europcar|Sixt|Thrifty|Goldcar)\b/gi;

/**
 * The company that hands over the car: the labelled supplier, not the agency that sold it, then the
 * sender. A company only mentioned counts when no other is ("we compare Hertz, Avis and Sixt").
 */
export function findCarCompany(text: string, sender: string | null): string | null {
  const labelled =
    /^[ \t]*(?:(?:local )?(?:car )?(?:rental )?supplier|(?:car )?rental company|(?:prepaid )?(?:tour )?voucher to|ספק הרכב|חברת ההשכרה)[ \t]*:[ \t]*([^\n:]{2,60})$/im
      .exec(text)?.[1]
      // "ZT- Thrifty": the agency's code for it.
      ?.replace(/^[A-Z]{2}\s?-\s+/, '')
      .trim();
  if (labelled && /\p{L}{3}/u.test(labelled) && !/^(?:see|as)\b/i.test(labelled))
    return capitalised(labelled);
  if (sender) return sender;
  const mentioned = new Set((text.match(COMPANIES) ?? []).map((c) => c.toLowerCase()));
  return mentioned.size === 1 ? capitalised([...mentioned][0]!) : null;
}

/** "EUROPCAR AUSTRIA" → "Europcar Austria". */
const capitalised = (name: string) =>
  /\p{Ll}/u.test(name) && name !== name.toLowerCase()
    ? name
    : name.toLowerCase().replace(/(?<!\p{L})\p{L}/gu, (c) => c.toUpperCase());

/** The trade's four-letter class ("IWMR": intermediate, estate, manual, with air conditioning), not SEAT or FORD. */
const CLASS_CODE =
  /^(?:[A-Z]\d?\s+)?[MNEHCDIJSRFGPULWOX][BCDWVLSTFJXPQZEMRHYNGK][MNCABD][RNDQHIECLSABMFVZUX]\s+(?=\p{Lu})/u;

/** "D1 IWMR Skoda Superb Stw or Similar Manual With a/c" → "Skoda Superb Stw or Similar". */
export function carName(candidates: string[]): string | null {
  const clean = candidates.map((c) =>
    c
      .replace(/(\bor similar\b).*$/i, '$1')
      .replace(/^[(\s]+/, '')
      .replace(CLASS_CODE, '')
      .trim(),
  );
  return (
    clean.find((c) => /\bor similar\b/i.test(c)) ??
    // A class alone ("CWMR", "Automatic, group I") names no car.
    clean.find((c) => !/^[A-Z]{4}$/.test(c) && !/transmi\w+/i.test(c)) ??
    clean[0] ??
    null
  );
}

const TITLE = '(?:mr|mrs|ms|miss|dr)\\.?';
/** "Levi Dana/Mrs" → "Levi Dana", "MR LEVI/DANA" → "LEVI DANA", "Dana Levi / Ron Levi" → both. */
export const driverNames = (v: string): string[] =>
  v
    .replace(/\s*\(.*\)$/, '')
    .split(/\s+\/\s+/)
    .map((n) =>
      n
        .replace(new RegExp(`^${TITLE}\\s+|/\\s*${TITLE}$`, 'gi'), '')
        .replace(/^([\p{L}'’-]+)\/([\p{L}'’-]+)$/u, '$1 $2')
        .trim(),
    );
