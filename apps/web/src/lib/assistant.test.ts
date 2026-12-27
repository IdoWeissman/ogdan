import { describe, expect, it } from 'vitest';
import {
  assistantClient,
  citedSources,
  createSseParser,
  describeSuggestion,
  failedQuestion,
  historyOf,
  parseBlocks,
  parseInline,
  questionsResetAt,
  withoutFailed,
  type AssistantEvent,
  type ChatMessage,
} from './assistant';

describe('assistant answers', () => {
  it('finds bold text and citations', () => {
    expect(parseInline('Flight **TP 1394** leaves 06:10 [S1][S2].')).toEqual([
      { kind: 'text', text: 'Flight ' },
      { kind: 'bold', text: 'TP 1394' },
      { kind: 'text', text: ' leaves 06:10 ' },
      { kind: 'cite', id: 'S1' },
      { kind: 'cite', id: 'S2' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('turns paragraphs and bullets into blocks', () => {
    expect(
      parseBlocks('Two payments:\n- Noa pays Maya\n- Daniel pays Ido\n\nThat settles it.'),
    ).toEqual([
      { kind: 'p', text: 'Two payments:' },
      { kind: 'ul', items: ['Noa pays Maya', 'Daniel pays Ido'] },
      { kind: 'p', text: 'That settles it.' },
    ]);
  });

  it('parses server-sent events split across chunks', () => {
    const got: AssistantEvent[] = [];
    const feed = createSseParser((e) => got.push(e));
    feed('data: {"type":"text","te');
    feed('xt":"Hi"}\n\ndata: {"type":"done","inputTokens":1,"outputTokens":2}\n\n');
    expect(got).toEqual([
      { type: 'text', text: 'Hi' },
      { type: 'done', inputTokens: 1, outputTokens: 2 },
    ]);
  });

  it('summarises suggestion cards', () => {
    const card = describeSuggestion(
      {
        id: 'c',
        tool: 'add_expense',
        args: { description: 'Coffee', amount: '9.00', paidBy: 'me' },
      },
      'EUR',
    );
    expect(card).toEqual({
      title: 'Add expense',
      lines: ['Coffee · €9.00', 'Paid by you · split equally with everyone'],
    });
  });
});

describe('suggestion cards', () => {
  const lines = (tool: 'propose_activity' | 'add_booking', args: Record<string, unknown>) =>
    describeSuggestion({ id: 'c', tool, args }, 'EUR').lines[1];

  it("write dates and booking types the app's way", () => {
    expect(
      lines('propose_activity', { title: 'Sail', date: '2026-12-28', startTime: '17:30' }),
    ).toBe('Mon, Dec 28 · 17:30');
    expect(
      lines('add_booking', { type: 'FLIGHT', title: 'Home', startLocal: '2026-12-30T18:05' }),
    ).toBe('Wed, Dec 30 · 18:05');
    expect(lines('propose_activity', { title: 'Sail', date: '2026-13-01' })).toBe('2026-13-01');
    expect(lines('add_booking', { type: 'CAR_RENTAL', title: 'Car' })).toBe('Car rental');
  });
});

describe('sources', () => {
  const source = (id: string) => ({ id, kind: 'BOOKING' as const, title: id, path: 'bookings' });

  it('are the ones the answer cites, numbered as it cites them', () => {
    const cited = citedSources({
      role: 'assistant',
      text: 'The stay [S3], then the flight [S1][S3] [S9].',
      sources: [source('S1'), source('S2'), source('S3')],
    });
    expect(cited.map((s) => [s.id, s.number])).toEqual([
      ['S3', 1],
      ['S1', 2],
    ]);
  });
});

describe('a failed answer', () => {
  const talk: ChatMessage[] = [
    { role: 'user', text: 'One' },
    { role: 'assistant', text: 'Answer' },
    { role: 'user', text: 'Two' },
  ];

  it('can be asked again in its place', () => {
    const failed: ChatMessage[] = [...talk, { role: 'assistant', text: 'Ha', error: 'Dropped' }];
    expect(failedQuestion(failed)).toBe('Two');
    expect(withoutFailed(failed)).toEqual(talk.slice(0, 2));
    expect(failedQuestion(talk.slice(0, 2))).toBeUndefined();
  });

  it('stays when it holds a suggestion, which may have been added', () => {
    const failed: ChatMessage[] = [
      ...talk,
      {
        role: 'assistant',
        text: '',
        error: 'Dropped',
        suggestions: [{ id: 'c', tool: 'add_expense', args: {}, state: 'saved' }],
      },
    ];
    expect(failedQuestion(failed)).toBeUndefined();
    expect(withoutFailed(failed)).toBe(failed);
  });
});

describe('daily questions', () => {
  it("reset at midnight UTC, on the reader's clock", () => {
    const now = new Date('2026-12-27T13:00:00Z');
    expect(questionsResetAt(now, 'Asia/Jerusalem')).toBe('02:00');
    expect(questionsResetAt(now, 'UTC')).toBe('00:00');
  });
});

describe('assistant client', () => {
  const events = (...list: AssistantEvent[]) =>
    list.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
  const clientFor = (res: Response) => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const client = assistantClient({
      baseUrl: 'https://api.example',
      fetch: async (url, init) => {
        calls.push({ url, headers: init.headers });
        return res;
      },
    });
    return { client, calls };
  };

  it('streams an answer from its own address', async () => {
    const { client, calls } = clientFor(
      new Response(
        events({ type: 'text', text: 'Hi' }, { type: 'done', inputTokens: 1, outputTokens: 1 }),
      ),
    );
    const got: string[] = [];
    await client.ask('t1', 'Hello?', [], (e) => got.push(e.type));
    expect(got).toEqual(['text', 'done']);
    expect(calls[0]!.url).toBe('https://api.example/api/trips/t1/assistant/ask');
  });

  it('fails when the connection drops before the answer is complete', async () => {
    const { client } = clientFor(new Response(events({ type: 'text', text: 'Hal' })));
    await expect(client.ask('t1', 'Hello?', [], () => undefined)).rejects.toThrow(
      /Couldn't reach Ogdan/,
    );
  });

  it("passes on the server's own message", async () => {
    const { client } = clientFor(Response.json({ error: 'Trip not found.' }, { status: 404 }));
    await expect(client.fetchStatus('t1')).rejects.toThrow('Trip not found.');
  });
});

describe('conversation history', () => {
  it('sends only what the API accepts: recent turns, from a question, without failures', () => {
    const long: ChatMessage[] = Array.from({ length: 13 }, (_, i) => ({
      role: i % 2 ? ('assistant' as const) : ('user' as const),
      text: `${i}`.padEnd(9000, '.'),
    }));
    const turns = historyOf([...long, { role: 'assistant', text: 'Half', error: 'Dropped' }]);
    expect(turns).toHaveLength(9);
    expect(turns[0]).toMatchObject({ role: 'user' });
    expect(turns.every((t) => t.content.length === 8000)).toBe(true);
  });
});
