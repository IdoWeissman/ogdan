/**
 * A stand-in for Claude that speaks the Messages API's streaming format, so the whole eval can be
 * tried without a key: it reads the trip with every tool, then gives a prepared answer.
 */
import { SUGGEST_TOOLS } from '../../src/assistant/agent.js';
import { citedIn, withCitations, type AnswerCase, type Sample } from './answer-score.js';

type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: unknown };

function stream(model: string, blocks: Block[]): Response {
  const frames: unknown[] = [
    { type: 'message_start', message: { model, usage: { input_tokens: 0, output_tokens: 0 } } },
  ];
  blocks.forEach((b, index) => {
    if (b.type === 'text')
      frames.push(
        { type: 'content_block_start', index, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index, delta: { type: 'text_delta', text: b.text } },
      );
    else
      frames.push(
        {
          type: 'content_block_start',
          index,
          content_block: { type: 'tool_use', id: `tool_${index}`, name: b.name, input: {} },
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
  frames.push({ type: 'message_delta', delta: { stop_reason }, usage: { output_tokens: 0 } });
  return new Response(frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  });
}

const cardTool = new Map(Object.entries(SUGGEST_TOOLS).map(([suggest, tool]) => [tool, suggest]));

export function scriptedClaude(c: AnswerCase, sample: Sample): typeof fetch {
  return async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as {
      model: string;
      messages: { content: string | { content: string }[] }[];
    };
    const last = body.messages.at(-1)!.content;
    if (typeof last === 'string') {
      const searches = [...citedIn(sample), c.question].map((query) => ({
        type: 'tool_use' as const,
        name: 'search_trip',
        input: { query },
      }));
      const reads = [
        'get_trip',
        'get_itinerary',
        'list_bookings',
        'list_proposals',
        'get_expenses',
      ];
      return stream(body.model, [
        ...searches,
        ...reads.map((name) => ({ type: 'tool_use' as const, name, input: {} })),
        ...(sample.cards ?? []).map((card) => ({
          type: 'tool_use' as const,
          name: cardTool.get(card.tool)!,
          input: card.args,
        })),
      ]);
    }
    const found = last.map((r) => r.content).join('\n\n');
    const idOf = (title: string) =>
      [...found.matchAll(/^\[(S\d+)\] (.+) \(\w+\)$/gm)].find((m) => m[2] === title)?.[1] ?? 'S0';
    const text = withCitations(sample, idOf);
    return stream(body.model, text ? [{ type: 'text', text }] : []);
  };
}
