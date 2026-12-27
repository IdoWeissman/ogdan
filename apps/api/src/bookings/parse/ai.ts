/**
 * Optional AI extraction with Claude. Used when ANTHROPIC_API_KEY is set; otherwise (or when the
 * call fails) the rule-based readers are used on their own. The model answers in JSON that the API
 * guarantees matches a schema (structured outputs), and every value is validated before it
 * reaches a draft.
 */
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { dateKey } from '../../lib/time.js';
import { normalize, printsBareTime, statesDate, timesIn } from './stated.js';
import { withProvenance, type AiContext, type Draft } from './types.js';
import { fieldsToCheck, type Evidence } from './verify.js';

export interface AiConfig {
  apiKey: string;
  model: string;
  /** Stronger model to retry with when the first result fails verification (optional). */
  escalationModel?: string | null;
  /** Override for tests. */
  fetch?: typeof fetch;
  /** Called after each API call with token usage and latency (used by the evals). */
  onUsage?: (usage: AiUsage) => void;
}

export interface AiUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
}

export interface AiInput {
  subject?: string | null;
  /** Email body / PDF text / pasted text. */
  text?: string | null;
  /** Raw calendar attachments (.ics / .vcs). */
  calendars?: string[];
  /** A photo or screenshot of a ticket. */
  image?: { mediaType: 'image/png' | 'image/jpeg'; data: Buffer } | null;
  /** PDFs, sent as documents so the model sees the pages, not just their text layer. */
  pdfs?: Buffer[];
  /**
   * Plain text of everything sent, used to check the model's quotes. Null for photos and
   * scanned PDFs, where there is no text to check against.
   */
  docText?: string | null;
  context?: AiContext;
}

/** The context as lines of the request, or null when there is none. */
export function contextLines(c: AiContext | undefined): string | null {
  const lines = [
    c?.sentAt && `Email sent: ${dateKey(c.sentAt)}`,
    c?.trip &&
      `Being added to a trip to ${c.trip.destination}, ${c.trip.startDate} to ${c.trip.endDate}`,
  ].filter(Boolean);
  return lines.length ? `Context (not part of the document):\n${lines.join('\n')}` : null;
}

const TYPES = [
  'FLIGHT',
  'STAY',
  'EVENT',
  'ATTRACTION',
  'TOUR',
  'TRANSPORT',
  'CAR_RENTAL',
  'DINING',
  'OTHER',
] as const;

const SYSTEM = `You read travel booking confirmations (emails, PDFs, ticket photos) and record every booking in them, answering in the JSON format you were given.

Rules:
- One booking per reservation. A round trip or multi-leg itinerary on one confirmation is ONE booking of type FLIGHT (or TRANSPORT for trains/buses/ferries) with one segment per leg, in order.
- title: short and human, never the email subject. Flights/trains: city names, "Tel Aviv ⇄ Rome" for a round trip, "Tel Aviv → Rome" one way (connections don't count as destinations). Stays: the property name. Events, tours, attractions, restaurants: the name of the show, place or venue.
- Times are local wall-clock times at that place, formatted "YYYY-MM-DDTHH:mm" (or "YYYY-MM-DD" when there is no time). Never convert to UTC. departTz/arriveTz/timeZone: IANA zone (e.g. "Europe/Rome") when you can tell the city, else null.
- Stays: startLocal = check-in, endLocal = check-out.
- Car rentals: type CAR_RENTAL (never TRANSPORT), title "Car rental · <rental company>", startLocal = pick-up, endLocal = drop-off, location = the pick-up place, address = the pick-up address, no segments. Airport transfers, taxis and shuttles are TRANSPORT.
- Gear hire (skis, bikes, surfboards) is OTHER, never DINING or CAR_RENTAL, even when it is "a reservation for 3 people".
- carRental (car rentals only; all empty for other types): dropOffLocation/dropOffAddress only when the car goes back somewhere else than it was picked up; car = the model or class as written ("Renault Clio or similar"); gearbox MANUAL or AUTOMATIC when stated; drivers = the named drivers, main driver first, as written; fuelPolicy as written ("Full to full"); insurance = what the cover includes and the excess, one line; pickUpInstructions = where the desk is and what to bring, at most 3 short sentences.
- price: the total actually paid for the whole booking including taxes and fees, as a decimal string with a dot ("324.97"); currency: ISO 4217 code. Not a per-person fare or a single tax line. Vouchers and package bookings often state no price: then leave it empty. Never use optional fees, deposits, parking, pet or resort fees as the price.
- travellers: number of people on the booking ("Dana Levi +1 guest" is 2). 0 when not stated.
- Stays: when check-in/check-out times appear only in the policy text ("Check-in from 4:00 PM", "Check-out by 11:00 AM"), use them.
- provider: the airline, hotel, venue or ticket seller (not the email service).
- bookingUrl: the link to view or manage this booking, if present. Not images, unsubscribe or marketing links.
- fromCode/toCode: 3-letter IATA airport codes for flights; fromName/toName: airport or station name.
- notes: short practical facts worth keeping (baggage allowance, terminal, seat, check-in instructions). One line each, max 5 lines.
- Context lines before the document only settle what it leaves open: a missing year (the first such date after the email was sent, or the one in the trip's dates; its weekday must match), or whether 05/06 is day or month first. Never record a date, place or price that only the context states: the booking may belong to another trip.
- Use an empty string (or 0 for travellers) for anything not stated. Never guess codes, numbers, prices or times.
- evidence: for confirmationCode, startLocal, endLocal and price, copy the exact text from the document you read each value from (a short verbatim snippet, e.g. "Total Amount: USD 1450.00"). Empty when the field is empty. Never paraphrase.
- If there is no booking at all, answer with an empty bookings list.`;

const str = { type: 'string' } as const;
const obj = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const CAR_RENTAL = obj({
  dropOffLocation: str,
  dropOffAddress: str,
  car: str,
  gearbox: { type: 'string', enum: ['', 'MANUAL', 'AUTOMATIC'] },
  drivers: { type: 'array', items: str },
  fuelPolicy: str,
  insurance: str,
  pickUpInstructions: str,
});

const SEGMENT = obj({
  carrier: str,
  number: str,
  fromCode: str,
  fromName: str,
  toCode: str,
  toName: str,
  departLocal: str,
  arriveLocal: str,
  departTz: str,
  arriveTz: str,
});

/** Verbatim snippets the values were read from; checked against the document. */
export const EVIDENCE_FIELDS = ['confirmationCode', 'startLocal', 'endLocal', 'price'] as const;

/**
 * The answer's shape (structured outputs: the API guarantees JSON matching it, on every model —
 * forced tool use isn't supported on the newest ones). Every field is required and "not stated"
 * is an empty string, which keeps the schema free of optional fields and unions (both are limited);
 * validation below turns "" into null.
 */
const SCHEMA = obj({
  bookings: {
    type: 'array',
    items: obj({
      type: { type: 'string', enum: TYPES },
      title: str,
      provider: str,
      confirmationCode: str,
      bookingUrl: str,
      startLocal: str,
      endLocal: str,
      timeZone: str,
      location: str,
      address: str,
      price: str,
      currency: str,
      travellers: { type: 'integer' },
      notes: str,
      segments: { type: 'array', items: SEGMENT },
      carRental: CAR_RENTAL,
      evidence: obj(Object.fromEntries(EVIDENCE_FIELDS.map((f) => [f, str]))),
    }),
  },
});

// --- validation: anything malformed becomes null instead of failing the whole import ---

const LOCAL = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;
const local = z
  .string()
  .nullish()
  .transform((v) => (v && LOCAL.test(v.trim()) ? v.trim() : null));
const text = (max: number) =>
  z
    .string()
    .nullish()
    .transform((v) => (v?.trim() ? v.trim().slice(0, max) : null));
const zone = z
  .string()
  .nullish()
  .transform((v) => {
    if (!v) return null;
    if (/^[+-]\d{2}:\d{2}$/.test(v)) return v;
    try {
      new Intl.DateTimeFormat('en', { timeZone: v });
      return v;
    } catch {
      return null;
    }
  });
const code3 = z
  .string()
  .nullish()
  .transform((v) => (v && /^[A-Za-z]{3}$/.test(v.trim()) ? v.trim().toUpperCase() : null));

const Segment = z.object({
  carrier: text(80),
  number: text(12),
  fromCode: code3,
  fromName: text(80),
  toCode: code3,
  toName: text(80),
  departLocal: local,
  arriveLocal: local,
  departTz: zone,
  arriveTz: zone,
});

const CarRental = z.object({
  dropOffLocation: text(200),
  dropOffAddress: text(300),
  car: text(120),
  gearbox: z
    .string()
    .nullish()
    .transform((v) => (v === 'MANUAL' || v === 'AUTOMATIC' ? v : null)),
  drivers: z
    .array(z.string())
    .catch([])
    .transform((names) =>
      names
        .map((n) => n.trim())
        .filter(Boolean)
        .slice(0, 8),
    ),
  fuelPolicy: text(200),
  insurance: text(500),
  pickUpInstructions: text(1000),
});

const Booking = z.object({
  type: z
    .preprocess((v) => (typeof v === 'string' ? v.toUpperCase() : v), z.enum(TYPES))
    .catch('OTHER'),
  title: z.string().trim().min(1).max(120),
  provider: text(120),
  confirmationCode: z
    .string()
    .nullish()
    .transform((v) => (v && /^[A-Za-z0-9-]{3,20}$/.test(v.trim()) ? v.trim().toUpperCase() : null)),
  bookingUrl: z
    .string()
    .nullish()
    .transform((v) => (v && /^https?:\/\/\S+$/.test(v.trim()) ? v.trim().slice(0, 2000) : null)),
  startLocal: local,
  endLocal: local,
  timeZone: zone,
  location: text(200),
  address: text(300),
  price: z
    .string()
    .nullish()
    .transform((v) => {
      const n = v ? Number(v.replace(/[^\d.]/g, '')) : NaN;
      return Number.isFinite(n) && n > 0 && n < 10_000_000 ? n.toFixed(2) : null;
    }),
  currency: z
    .string()
    .nullish()
    .transform((v) => (v && /^[A-Za-z]{3}$/.test(v.trim()) ? v.trim().toUpperCase() : null)),
  travellers: z
    .number()
    .int()
    .nullish()
    .transform((v) => (v && v > 0 && v < 100 ? v : null)),
  notes: text(1000),
  segments: z.array(Segment).max(12).catch([]),
  carRental: CarRental.nullish().catch(null),
});

const Result = z.object({
  bookings: z.array(z.unknown()).transform((all) => all.slice(0, 30)),
});

const EvidenceSchema = z
  .object(Object.fromEntries(EVIDENCE_FIELDS.map((f) => [f, z.string().max(500).catch('')])))
  .partial()
  .catch({});

/**
 * Validated drafts from the model's tool input. Invalid bookings are dropped one by one, and each
 * draft lists the fields its evidence doesn't support (`toCheck`).
 */
export function draftsFromAi(
  input: unknown,
  docText: string | null = null,
  context?: AiContext,
): Draft[] {
  const parsed = Result.safeParse(input);
  if (!parsed.success) return [];
  const drafts: Draft[] = [];
  for (const raw of parsed.data.bookings) {
    const b = Booking.safeParse(raw);
    if (!b.success) continue;
    const segments = b.data.segments
      .filter((s) => s.departLocal)
      .map((s) => ({ ...s, departLocal: s.departLocal! }));
    const carRental = b.data.type === 'CAR_RENTAL' ? (b.data.carRental ?? null) : null;
    const draft = withProvenance({ ...b.data, segments, carRental });
    const evidence = EvidenceSchema.parse(
      (raw as { evidence?: unknown }).evidence ?? {},
    ) as Evidence;
    draft.toCheck = fieldsToCheck(draft, evidence, docText, context);
    drafts.push(draft);
  }
  return drafts;
}

/**
 * How much of a booking needs a second look; lower is better. Something its type can't be without
 * (when it starts, a stay's end, a flight's legs) weighs more than a value that was flagged.
 */
const doubtOf = (d: Draft) =>
  (d.toCheck?.length ?? 0) +
  (d.startLocal || d.segments.length ? 0 : 3) +
  (d.type === 'STAY' && !d.endLocal ? 3 : 0) +
  (d.type === 'FLIGHT' && !d.segments.length ? 3 : 0);

/** Words of a title that tell two bookings apart: not "tour", "ticket" or "hotel". */
const nameWords = (d: Draft) =>
  new Set(
    (normalize(d.title).match(/\p{L}{3,}/gu) ?? []).filter(
      (w) =>
        !/^(?:the|and|for|with|tours?|tickets?|hotel|stay|booking|reservation|visit|entry|guided|flight|train|rental|hire|car|סיור|מלון|כרטיס|הזמנה|טיסה)$/.test(
          w,
        ),
    ),
  );

const legNumbers = (d: Draft) =>
  new Set(d.segments.flatMap((s) => s.number?.replace(/\s/g, '').toUpperCase() ?? []));

const startOf = (d: Draft) => d.segments[0]?.departLocal ?? d.startLocal ?? null;

/** When a booking starts, if the document states that (or, for a photo, its quote does). */
function knownStart(d: Draft, docText: string | null): string | null {
  const start = startOf(d);
  if (!start) return null;
  if (!docText)
    return d.toCheck?.includes(d.segments.length ? 'segments' : 'startLocal') ? null : start;
  const time = start.slice(11, 16);
  if (time && !timesIn(docText).has(time) && !printsBareTime(docText, time)) return null;
  // The year may be nowhere in the document, so a day and month are enough here.
  return statesDate(docText, start, () => true) ? start : null;
}

/**
 * How sure it is that two answers' bookings are the same one; 0 when they aren't. Two that both
 * fit the document but differ in code, day or time are two bookings, whatever they are called.
 */
function likeness(a: Draft, b: Draft, docText: string | null): number {
  if (a.confirmationCode && b.confirmationCode && a.confirmationCode !== b.confirmationCode)
    return 0;
  const [sa, sb] = [knownStart(a, docText), knownStart(b, docText)];
  const stays = a.type === 'STAY' && b.type === 'STAY';
  // One may give only the day, and two stays in one place don't start on one day.
  const known = Math.min(sa?.length ?? 0, sb?.length ?? 0, stays ? 10 : 16);
  if (sa?.slice(0, known) !== sb?.slice(0, known) && known) return 0;

  const [startA, startB] = [startOf(a), startOf(b)];
  const sameStart = startA && startA === startB ? 2 : 0;
  const sameDay = !startA || !startB || startA.slice(0, 10) === startB.slice(0, 10);
  const numbers = legNumbers(b);
  if ([...legNumbers(a)].some((n) => numbers.has(n))) return 8 + sameStart;
  const code = a.confirmationCode && a.confirmationCode === b.confirmationCode ? 2 : 0;
  const [wa, wb] = [nameWords(a), nameWords(b)];
  if ([...wa].some((w) => wb.has(w))) return 3 + code + sameStart + (sameDay ? 1 : 0);
  // One order can hold several bookings, so a shared code alone needs the same type and day.
  if (a.type !== b.type) return 0;
  if (code && (sameDay || !sa || !sb)) return code + sameStart;
  if (!sameDay) return 0;
  // A bare "Tour" could be any of them.
  return !wa.size || !wb.size ? 1 + sameStart : 0;
}

const flagged = (d: Draft, field: string): Draft => ({
  ...d,
  toCheck: [...new Set([...(d.toCheck ?? []), field])],
});

/** The better of two readings of one booking: less to check, or the stronger model's on a tie. */
function betterReading(first: Draft, second: Draft): Draft {
  const [a, b] = [legNumbers(first), legNumbers(second)];
  if (a.size === b.size && [...a].every((n) => b.has(n)))
    return doubtOf(first) < doubtOf(second) ? first : second;
  // One of them left a leg out: the fuller one. Flagged when each has a leg the other lacks.
  const [full, other] = a.size > b.size ? [first, b] : [second, a];
  const has = legNumbers(full);
  return [...other].every((n) => has.has(n)) ? full : flagged(full, 'segments');
}

/**
 * The better of two answers, booking by booking. A booking that only the first model found is kept,
 * flagged so a person decides, unless its legs are all in another ("round trip" against two
 * one-ways).
 */
function better(
  first: Draft[] | null,
  second: Draft[] | null,
  docText: string | null,
): Draft[] | null {
  if (!second?.length) return first?.length ? first : (second ?? first);
  if (!first?.length) return second;
  const pairs = first
    .flatMap((f) => second.map((s) => ({ f, s, like: likeness(f, s, docText) })))
    .filter((p) => p.like > 0)
    .sort((a, b) => b.like - a.like);
  const readings = new Map<Draft, Draft>();
  const paired = new Set<Draft>();
  for (const { f, s } of pairs)
    if (!paired.has(f) && !readings.has(s)) {
      readings.set(s, f);
      paired.add(f);
    }
  const kept = second.map((s) => {
    const f = readings.get(s);
    return f ? betterReading(f, s) : s;
  });
  const legKeys = (d: Draft) =>
    d.segments.map((s) => `${s.number?.replace(/\s/g, '')} ${s.departLocal.slice(0, 10)}`);
  const inKept = new Set(kept.flatMap(legKeys));
  const repeats = (d: Draft) => d.segments.length > 0 && legKeys(d).every((k) => inKept.has(k));
  return [
    ...kept,
    ...first.filter((f) => !paired.has(f) && !repeats(f)).map((f) => flagged(f, 'title')),
  ];
}

/**
 * Reads the bookings with Claude: the fast model first, and the stronger model when the first
 * answer failed, found nothing, or has something to check. Returns null when the calls fail, so
 * callers fall back to rules.
 */
export async function extractWithAi(cfg: AiConfig, input: AiInput): Promise<Draft[] | null> {
  const first = await callModel(cfg, cfg.model, input);
  const stronger = cfg.escalationModel;
  if (!stronger || stronger === 'none' || stronger === cfg.model) return first;
  if (first?.length && first.every((d) => doubtOf(d) === 0)) return first;
  const second = await callModel(cfg, stronger, input);
  return better(first, second, input.docText ?? null);
}

async function callModel(cfg: AiConfig, model: string, input: AiInput): Promise<Draft[] | null> {
  const content: Anthropic.ContentBlockParam[] = [];
  if (input.image)
    content.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: input.image.mediaType,
        data: input.image.data.toString('base64'),
      },
    });
  for (const pdf of input.pdfs ?? [])
    content.push({
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: pdf.toString('base64') },
    });
  const parts = [
    contextLines(input.context),
    input.subject ? `Subject: ${input.subject}` : null,
    input.text ? `Content:\n${input.text.slice(0, 40_000)}` : null,
    ...(input.calendars ?? []).map((c, i) => `Calendar attachment ${i + 1}:\n${c.slice(0, 5_000)}`),
  ].filter(Boolean);
  content.push({
    type: 'text',
    text: parts.join('\n\n') || 'Read the booking in the attached file.',
  });

  const started = Date.now();
  try {
    const client = new Anthropic({
      apiKey: cfg.apiKey,
      fetch: cfg.fetch,
      timeout: 90_000,
      maxRetries: 1,
    });
    const res = await client.messages.create({
      model,
      // Thinking counts too: a lower cap cut long itineraries off, which fails the whole call.
      max_tokens: 8_192,
      // The prompt and schema never change: cache them across imports.
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content }],
    });
    cfg.onUsage?.({
      model,
      inputTokens:
        (res.usage?.input_tokens ?? 0) +
        (res.usage?.cache_read_input_tokens ?? 0) +
        (res.usage?.cache_creation_input_tokens ?? 0),
      outputTokens: res.usage?.output_tokens ?? 0,
      ms: Date.now() - started,
    });
    // A refusal or a cut-off answer may not match the schema: treat it as a failed call.
    if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') return null;
    const text = res.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('');
    return text ? draftsFromAi(JSON.parse(text), input.docText ?? null, input.context) : null;
  } catch (err) {
    const why =
      err instanceof Anthropic.APIError
        ? `HTTP ${err.status ?? '?'} ${err.message.slice(0, 200)}`
        : err instanceof Error
          ? err.message
          : String(err);
    console.warn(`AI extraction failed (${model}): ${why}`);
    return null;
  }
}
