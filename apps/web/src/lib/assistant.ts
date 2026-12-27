/**
 * Client for the trip assistant: status, streaming answers (SSE over fetch), confirm, and the
 * conversation's state. The website and the phone app both use it, each with its own transport.
 */
import { formatDay, formatMoney } from './format';
import { getLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';
import { isPartOfDay, partLabel } from './partOfDay';

export type SourceKind = 'TRIP' | 'BOOKING' | 'ACTIVITY' | 'EXPENSE' | 'DOCUMENT';
export type SuggestTool = 'add_booking' | 'propose_activity' | 'add_expense';

export interface Source {
  id: string;
  kind: SourceKind;
  title: string;
  /** Trip page, relative to /trips/:tripId. */
  path: string;
}

export interface Suggestion {
  id: string;
  /** Sent back on Confirm: the server adds a card once, however often it's confirmed. */
  key?: string;
  tool: SuggestTool;
  args: Record<string, unknown>;
}

export type AssistantEvent =
  | { type: 'status'; text: string }
  | { type: 'text'; text: string }
  | ({ type: 'source' } & Source)
  /** `replaces`: the card it corrects, by its place in the `cards` sent with the question. */
  | ({ type: 'suggestion'; replaces?: number } & Suggestion)
  | { type: 'done'; inputTokens: number; outputTokens: number }
  | { type: 'error'; message: string };

export interface AssistantStatus {
  enabled: boolean;
  semantic: boolean;
  remaining: number;
  limit: number;
}

/** Splits an SSE byte stream into JSON events. Exported for tests. */
export function createSseParser(onEvent: (e: AssistantEvent) => void) {
  let buffer = '';
  return (chunk: string) => {
    buffer += chunk;
    let cut: number;
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const frame = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const data = frame
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .join('');
      if (data) onEvent(JSON.parse(data) as AssistantEvent);
    }
  };
}

/** How a client reaches the API: the website by its cookie, the phone app by its session token. */
export interface AssistantTransport {
  /** The API's address; empty for the website's own origin. */
  baseUrl?: string;
  fetch: (url: string, init: AssistantRequest) => Promise<AssistantResponse>;
}

export interface AssistantRequest {
  method?: 'POST';
  headers: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

/** The parts of a fetch Response used here (Expo's fetch has its own Response type). */
export interface AssistantResponse {
  ok: boolean;
  status: number;
  body: ReadableStream<Uint8Array> | null;
  json(): Promise<unknown>;
}

/** The API said no, so nothing was saved. Any other failure may come after the save. */
class Refused extends Error {}

const unreachable = (cause?: unknown) => new Error(messagesFor().common.unreachable, { cause });

export function assistantClient({ baseUrl = '', fetch }: AssistantTransport) {
  /** An answer from the API, or an Error whose message can be shown. */
  async function call(tripId: string, path: string, body?: unknown, signal?: AbortSignal) {
    const res = await fetch(`${baseUrl}/api/trips/${tripId}/assistant${path}`, {
      headers: {
        'accept-language': getLocale(),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { method: 'POST' as const, body: JSON.stringify(body) }),
      signal,
    }).catch((err: unknown) => {
      throw unreachable(err);
    });
    if (!res.ok) {
      const said = (await res.json().catch(() => null)) as { error?: string } | null;
      const message = said?.error ?? messagesFor().common.somethingWrong;
      // 409: the API can't tell whether an earlier Confirm of the same card was saved.
      const refused = res.status >= 400 && res.status < 500 && res.status !== 409;
      throw refused ? new Refused(message) : new Error(message);
    }
    return res;
  }

  return {
    async fetchStatus(tripId: string): Promise<AssistantStatus> {
      return (await (await call(tripId, '')).json()) as AssistantStatus;
    },

    /** Streams one answer. Rejects when the connection drops before the answer is complete. */
    async ask(
      tripId: string,
      question: string,
      conversation: Conversation,
      onEvent: (e: AssistantEvent) => void,
      signal?: AbortSignal,
    ): Promise<void> {
      const res = await call(tripId, '/ask', { question, ...conversation }, signal);
      if (!res.body) throw unreachable();
      let complete = false;
      const feed = createSseParser((e) => {
        if (e.type === 'done' || e.type === 'error') complete = true;
        onEvent(e);
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read().catch((err: unknown) => {
          throw unreachable(err);
        });
        if (done) break;
        feed(decoder.decode(value, { stream: true }));
      }
      if (!complete) throw unreachable();
    },

    async confirmSuggestion(tripId: string, s: Suggestion): Promise<void> {
      await call(tripId, '/confirm', { tool: s.tool, args: s.args, key: s.key });
    },
  };
}

/** The website's client: same origin, signed in by its cookie. */
export const { fetchStatus, ask, confirmSuggestion } = assistantClient({
  fetch: (url, init) => fetch(url, { ...init, credentials: 'include' }),
});

/** A question or answer as the API takes it back for context. */
export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

export type SuggestionCard = Suggestion & {
  /** `replaced`: the assistant has since suggested a correction of it. */
  state?: 'saving' | 'saved' | 'dismissed' | 'replaced';
  error?: string;
  /** A Confirm failed in a way that may have saved it. */
  unsure?: boolean;
};

/** What a card becomes when its Confirm failed. */
export const confirmFailed = (err: unknown): Partial<SuggestionCard> => ({
  state: undefined,
  error: (err as Error).message,
  // Never back to false: a later refusal says nothing about the first try.
  ...(err instanceof Refused ? {} : { unsure: true }),
});

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  sources?: Source[];
  suggestions?: SuggestionCard[];
  status?: string | null;
  error?: string;
  pending?: boolean;
  /** Ended by the person before it was complete. */
  stopped?: boolean;
}

/** The API reads at most this many earlier turns, and refuses a turn longer than this. */
const HISTORY_TURNS = 10;
const MAX_TURN_CHARS = 8000;

/** The conversation so far, as sent with the next question: failed answers are left out. */
export function historyOf(messages: ChatMessage[]): Turn[] {
  const turns = messages
    .filter((m) => !m.error && m.text.trim())
    .slice(-HISTORY_TURNS)
    .map((m) => ({ role: m.role, content: m.text.slice(0, MAX_TURN_CHARS) }));
  const firstQuestion = turns.findIndex((t) => t.role === 'user');
  return firstQuestion < 0 ? [] : turns.slice(firstQuestion);
}

/** What went before a question: the turns, and what became of the suggestions in them. */
export interface Conversation {
  history: Turn[];
  cards: { what: string; state: 'added' | 'dismissed' | 'waiting' | 'unsure' }[];
}

const MAX_CARDS = 20;

/** The cards the API is told about, in order: a correction names one by its place here. */
const sentCards = (messages: ChatMessage[]) =>
  messages.flatMap((m) => m.suggestions ?? []).slice(-MAX_CARDS);

export const conversationOf = (messages: ChatMessage[], tripCurrency: string): Conversation => ({
  history: historyOf(messages),
  cards: sentCards(messages).map((card) => {
    const { title, lines } = describeSuggestion(card, tripCurrency);
    return {
      what: `${title}: ${lines[0]}`.replace(/[\u2066-\u2069]/g, '').slice(0, 300),
      state:
        card.state === 'saved'
          ? 'added'
          : card.state === 'saving' || card.unsure
            ? 'unsure'
            : card.state === 'dismissed' || card.state === 'replaced'
              ? 'dismissed'
              : 'waiting',
    };
  }),
});

/** Adds a question and the answer that's on its way. */
export const withQuestion = (
  messages: ChatMessage[],
  question: string,
  status: string,
): ChatMessage[] => [
  ...messages,
  { role: 'user', text: question },
  { role: 'assistant', text: '', sources: [], suggestions: [], pending: true, status },
];

const patchLast = (messages: ChatMessage[], fn: (m: ChatMessage) => ChatMessage) =>
  messages.map((m, i) => (i === messages.length - 1 ? fn(m) : m));

/**
 * Folds away the card that a new suggestion corrects. One that was added stays, and so does one
 * that may have been.
 */
const withReplaced = (messages: ChatMessage[], replaces: number): ChatMessage[] => {
  const corrected = sentCards(messages.slice(0, -1))[replaces - 1];
  return messages.map((m) => ({
    ...m,
    suggestions: m.suggestions?.map((s) =>
      s === corrected && !s.state && !s.unsure
        ? { ...s, state: 'replaced' as const, error: undefined }
        : s,
    ),
  }));
};

/** Applies a streamed event to the answer in progress (the last message). */
export const withEvent = (messages: ChatMessage[], e: AssistantEvent): ChatMessage[] =>
  patchLast(
    e.type === 'suggestion' && e.replaces ? withReplaced(messages, e.replaces) : messages,
    (m) => {
      switch (e.type) {
        case 'status':
          return { ...m, status: e.text };
        case 'text':
          return { ...m, text: m.text + e.text, status: null };
        case 'source':
          return { ...m, sources: [...(m.sources ?? []), e] };
        case 'suggestion':
          return { ...m, suggestions: [...(m.suggestions ?? []), e] };
        case 'error':
          return { ...m, error: e.message };
        case 'done':
          return m;
      }
    },
  );

/** Ends the answer in progress, with the reason when it failed. */
export const withAnswerEnded = (messages: ChatMessage[], error?: string): ChatMessage[] =>
  patchLast(messages, (m) => ({
    ...m,
    pending: false,
    status: null,
    ...(error ? { error } : {}),
  }));

/** Ends the answer in progress because the person stopped it; what was written stays. */
export const withAnswerStopped = (messages: ChatMessage[]): ChatMessage[] =>
  withAnswerEnded(patchLast(messages, (m) => ({ ...m, stopped: true })));

/**
 * The question to send again when the last answer failed or was stopped, else undefined. Not when it left a
 * suggestion: asking again could bring the same one twice, each to be added.
 */
export const failedQuestion = (messages: ChatMessage[]): string | undefined => {
  const last = messages.at(-1);
  return (last?.error || last?.stopped) && !last.suggestions?.length
    ? messages.at(-2)?.text
    : undefined;
};

/** Takes a failed or stopped answer and its question off the end, to ask again. */
export const withoutFailed = (messages: ChatMessage[]): ChatMessage[] =>
  failedQuestion(messages) === undefined ? messages : messages.slice(0, -2);

/** A source an answer cites, with the number shown in the text and beside its title. */
export type CitedSource = Source & { number: number };

/**
 * The sources an answer cites, numbered in the order it cites them. A search finds more than the
 * answer uses; the rest would read as sources they aren't.
 */
export function citedSources({ text, sources = [] }: ChatMessage): CitedSource[] {
  const ids = [...new Set([...text.matchAll(/\[(S\d+)\]/g)].map((m) => m[1]))];
  return ids
    .flatMap((id) => sources.find((s) => s.id === id) ?? [])
    .map((s, i) => ({ ...s, number: i + 1 }));
}

/** When today's questions reset, "HH:MM" on the reader's clock (the server counts days in UTC). */
export function questionsResetAt(now = new Date(), timeZone?: string): string {
  const reset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(reset);
}

/** Trip section where a confirmed suggestion shows up. */
export const sectionOf: Record<SuggestTool, 'expenses' | 'proposals' | 'bookings'> = {
  add_expense: 'expenses',
  propose_activity: 'proposals',
  add_booking: 'bookings',
};

/** Changes one suggestion card of one message (card ids repeat from answer to answer). */
export const withCard = (
  messages: ChatMessage[],
  messageIndex: number,
  cardId: string,
  patch: Partial<SuggestionCard>,
): ChatMessage[] =>
  messages.map((m, i) =>
    i === messageIndex
      ? {
          ...m,
          suggestions: m.suggestions?.map((s) => (s.id === cardId ? { ...s, ...patch } : s)),
        }
      : m,
  );

/** Inline pieces of an answer: plain text, **bold**, and citations like [S2]. */
export type Inline =
  { kind: 'text'; text: string } | { kind: 'bold'; text: string } | { kind: 'cite'; id: string };

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\[(S\d+)\]/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ kind: 'text', text: text.slice(last, m.index) });
    out.push(m[1] !== undefined ? { kind: 'bold', text: m[1] } : { kind: 'cite', id: m[2]! });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}

/** Answer text as paragraphs and bullet lists (the model is asked for nothing fancier). */
export type BlockNode =
  | { kind: 'p'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[]; start: number };

export function parseBlocks(text: string): BlockNode[] {
  const blocks: BlockNode[] = [];
  for (const para of text.trim().split(/\n{2,}/)) {
    const first = blocks.length;
    for (const line of para.split('\n').filter((l) => l.trim())) {
      const open = blocks.length > first ? blocks.at(-1) : undefined;
      const [, number, item] = /^\s*(?:[-*•]|(\d+)\.)\s+(.*)$/.exec(line) ?? [];
      if (item !== undefined) {
        if (open?.kind === (number ? 'ol' : 'ul') && 'items' in open) open.items.push(item);
        else if (number) blocks.push({ kind: 'ol', items: [item], start: Number(number) });
        else blocks.push({ kind: 'ul', items: [item] });
      } else if (open?.kind === 'p') open.text += `\n${line}`;
      else blocks.push({ kind: 'p', text: line });
    }
  }
  return blocks;
}

/** "America/New_York" → "New York": what people call a time zone. "Etc/GMT+3" has no city. */
const cityOf = (zone: unknown) => {
  const name = String(zone);
  return name.startsWith('Etc/') ? name : name.split('/').at(-1)!.replaceAll('_', ' ');
};

/**
 * What a suggestion card will add: the first line names it, the others say everything else that
 * Confirm saves, so nothing is saved unseen. An argument added to these tools needs a place here.
 */
export function describeSuggestion(
  s: Suggestion,
  tripCurrency: string,
): { title: string; lines: string[] } {
  const a = s.args;
  const t = messagesFor().assistant.suggest;
  const text = (v: unknown) => (v == null || v === '' ? undefined : String(v));
  /** In Hebrew each part is an isolate, so a code and the number after it don't join and swap. */
  const isolate = (part: string) => (getLocale() === 'he' ? `\u2068${part}\u2069` : part);
  const joined = (...parts: (string | undefined)[]) =>
    parts
      .filter((part): part is string => !!part)
      .map((part, _, all) => (all.length > 1 ? isolate(part) : part))
      .join(' · ');
  const money = (v: unknown, currency = text(a.currency) ?? tripCurrency) => {
    if (!text(v)) return undefined;
    try {
      return formatMoney(Number(v), currency);
    } catch {
      return `${String(v)} ${currency}`; // not a currency code
    }
  };
  /** "2026-12-28T18:05" → "Mon, Dec 28 · 18:05"; just the time when it's on the day `after`. */
  const when = (v: unknown, after?: unknown) => {
    const [, day, time] = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(String(v ?? '')) ?? [];
    if (!day || Number.isNaN(Date.parse(day))) return text(v);
    return time && text(after)?.startsWith(day) ? time : joined(formatDay(day), time);
  };
  const between = (from: unknown, to: unknown) =>
    [when(from), when(to, from)].filter(Boolean).join(' – ');
  const who = (name: unknown) => (name === 'me' ? t.me : String(name));
  const card = (title: string, first: string, ...rest: (string | undefined)[]) => ({
    title,
    lines: [first, ...rest.filter((l): l is string => !!l)],
  });

  switch (s.tool) {
    case 'add_expense':
      return card(
        t.addExpense,
        joined(text(a.description), money(a.amount)),
        t.paidBy(
          a.paidBy === 'me' || !a.paidBy ? null : String(a.paidBy),
          Array.isArray(a.splitBetween) ? a.splitBetween.map(who) : null,
        ),
        joined(
          messagesFor().expenses.categories[text(a.category) ?? 'Other'] ?? text(a.category),
          // The API counts an expense on its UTC day.
          Number.isNaN(Date.parse(String(a.spentAt)))
            ? messagesFor().expenses.today
            : formatDay(new Date(String(a.spentAt)).toISOString()),
        ),
      );
    case 'propose_activity':
      return card(
        t.propose,
        String(a.title),
        joined(
          when(a.date),
          text(a.startTime) ??
            (typeof a.partOfDay === 'string' && isPartOfDay(a.partOfDay)
              ? partLabel(a.partOfDay)
              : undefined),
          text(a.location),
          text(a.costPerPerson) && t.perPerson(money(a.costPerPerson) ?? ''),
        ) || t.forVote,
        text(a.description),
      );
    case 'add_booking': {
      // With legs, the API takes the times from them.
      const legs = Array.isArray(a.segments) ? (a.segments as Record<string, unknown>[]) : [];
      const at = (time: unknown, zone: unknown, after?: unknown) =>
        text(time) &&
        [when(time, after), text(zone) && `(${t.zone(cityOf(zone))})`].filter(Boolean).join(' ');
      return card(
        t.addBooking,
        joined(String(a.title), text(a.provider)),
        joined(
          (messagesFor().bookingText.types as Record<string, string>)[String(a.type)] ??
            text(a.type),
          legs.length ? undefined : between(a.startLocal, a.endLocal),
          text(a.location),
          money(a.price),
        ),
        ...legs.map((leg) =>
          joined(
            [leg.carrier, leg.number].filter(Boolean).join(' '),
            [text(leg.fromCode) ?? text(leg.fromName), text(leg.toCode) ?? text(leg.toName)]
              .filter(Boolean)
              .join(' – '),
            [at(leg.departLocal, leg.departTz), at(leg.arriveLocal, leg.arriveTz, leg.departLocal)]
              .filter(Boolean)
              .join(' – '),
          ),
        ),
        joined(
          text(a.confirmationCode) && t.code(String(a.confirmationCode)),
          text(a.travellers) && t.travellers(Number(a.travellers)),
          text(a.timeZone) && t.timesIn(cityOf(a.timeZone)),
        ),
        text(a.address),
        text(a.bookingUrl),
        text(a.notes),
      );
    }
  }
}
