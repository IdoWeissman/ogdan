import { withoutCards } from './cards.js';

/**
 * A stand-in for Claude with a few prepared answers (`ASSISTANT_DRIVER=demo`), so CI screenshots
 * and a local setup without a key can show the trip assistant. It speaks the Messages API's
 * streaming format, so the agent loop, its tools, the search and the sources are the real ones.
 * Never calls Anthropic; refused in production (config.ts).
 *
 *   "Add an 18 euro taxi expense" → a suggested expense to confirm
 *   "What is my policy number?" → that it can't read private documents, and where they are
 *   anything else ("Where are we staying?") → searches the trip and lists what it found, with sources
 */

type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: unknown };

interface DemoRequest {
  messages: { role: string; content: string | { type: string; content?: string }[] }[];
}

function stream(blocks: Block[]): Response {
  const frames: unknown[] = [{ type: 'message_start', message: { usage: {} } }];
  blocks.forEach((b, index) => {
    if (b.type === 'text')
      frames.push(
        { type: 'content_block_start', index, content_block: { type: 'text' } },
        ...(b.text.match(/.{1,24}/gsu) ?? []).map((piece) => ({
          type: 'content_block_delta',
          index,
          delta: { type: 'text_delta', text: piece },
        })),
      );
    else
      frames.push(
        {
          type: 'content_block_start',
          index,
          content_block: { type: 'tool_use', id: `demo_${index}`, name: b.name },
        },
        {
          type: 'content_block_delta',
          index,
          delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) },
        },
      );
    frames.push({ type: 'content_block_stop', index });
  });
  const stop_reason = blocks.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn';
  frames.push({ type: 'message_delta', delta: { stop_reason }, usage: {} });
  return new Response(frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  });
}

const isHebrew = (s: string) => /[\u0590-\u05ff]/.test(s);

/** "Add an 18 euro taxi expense" → a taxi, 18.00; null when the question doesn't ask to add anything. */
function expenseIn(question: string) {
  const m = /^add an? (\d+(?:\.\d{1,2})?) euro (.+) expense/i.exec(question.trim());
  if (!m) return null;
  const what = m[2]!;
  return {
    description: what[0]!.toUpperCase() + what.slice(1),
    amount: Number(m[1]).toFixed(2),
    category: /taxi|train|bus/i.test(what) ? 'Transport' : 'Other',
  };
}

/** The bookings (else anything) in search_trip's result, as an answer that cites them. */
function answerFrom(found: string, hebrew: boolean): string {
  const hits = found
    .split(/\n\n(?=\[S\d+\] )/)
    .map((hit) => /^\[(S\d+)\] (.+) \((\w+)\)\n([\s\S]*)$/.exec(hit))
    .filter((m) => m !== null)
    .map(([, id, title, kind, content]) => ({ id, title, kind, content: content! }));
  const hit = hits.find((h) => h.kind === 'booking') ?? hits[0];
  if (!hit)
    return hebrew ? 'לא מצאתי על זה כלום בטיול.' : 'I found nothing about that on this trip.';
  const facts = hit.content
    .split('\n')
    .filter((l) => /^(Check-in|Check-out|Starts|Address|Notes|Paid by|Date|Where|Time): /.test(l))
    .slice(0, 4);
  const lead = hebrew ? 'זה מה שיש בטיול:' : "Here's what the trip has:";
  return [`${lead} **${hit.title}** [${hit.id}].`, facts.map((f) => `- ${f}`).join('\n')]
    .filter(Boolean)
    .join('\n\n');
}

export const demoClaude: typeof fetch = async (_url, init) => {
  const { messages } = JSON.parse(String(init?.body)) as DemoRequest;
  const last = messages.at(-1)!.content;
  const question = withoutCards(
    messages.findLast((m) => typeof m.content === 'string')!.content as string,
  );
  const hebrew = isHebrew(question);
  const expense = expenseIn(question);

  if (typeof last === 'string') {
    if (
      /\b(insurance|policy|passport|visa|licen[cs]e)\b|ביטוח|פוליסה|דרכון|ויזה|רישיון/i.test(
        question,
      )
    )
      return stream([
        {
          type: 'text',
          text: hebrew
            ? 'אני לא יכול לקרוא מסמכים פרטיים. המסמכים שהוספת או ששיתפו איתך נמצאים בהזמנות, תחת מסמכים פרטיים.'
            : "I can't read private documents. The ones you added, or that were shared with you, are under Bookings, in Private documents.",
        },
      ]);
    if (expense) return stream([{ type: 'tool_use', name: 'suggest_expense', input: expense }]);
    // Keyword search reads English words, and the demo trip is written in English.
    const query = /ישנים|לנים/.test(question) ? 'staying' : question;
    return stream([{ type: 'tool_use', name: 'search_trip', input: { query } }]);
  }
  if (expense)
    return stream([
      {
        type: 'text',
        text: hebrew
          ? 'הנה ההוצאה. היא תתווסף רק אחרי אישור.'
          : "Here's the expense. It's added once you confirm it.",
      },
    ]);
  const found = last.map((r) => r.content ?? '').join('\n\n');
  return stream([{ type: 'text', text: answerFrom(found, hebrew) }]);
};
