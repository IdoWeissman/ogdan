import { describe, expect, it } from 'vitest';
import {
  assistantClient,
  citedSources,
  confirmFailed,
  conversationOf,
  createSseParser,
  describeSuggestion,
  failedQuestion,
  historyOf,
  parseBlocks,
  parseInline,
  questionsResetAt,
  withEvent,
  withoutFailed,
  type AssistantEvent,
  type ChatMessage,
  type SuggestTool,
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

  it('keeps the numbers of numbered steps', () => {
    expect(parseBlocks('1. Tram\n2. Castle\n\n3. Dinner\n- or a snack')).toEqual([
      { kind: 'ol', start: 1, items: ['Tram', 'Castle'] },
      { kind: 'ol', start: 3, items: ['Dinner'] },
      { kind: 'ul', items: ['or a snack'] },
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
      lines: ['Coffee · €9.00', 'Paid by you · split equally with everyone', 'Other · Today'],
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
    ).toBe('Flight · Wed, Dec 30 · 18:05');
    expect(lines('propose_activity', { title: 'Sail', date: '2026-13-01' })).toBe('2026-13-01');
    expect(lines('add_booking', { type: 'CAR_RENTAL', title: 'Car' })).toBe('Car rental');
  });
});

describe('a suggestion card says everything Confirm saves', () => {
  const all = (tool: SuggestTool, args: Record<string, unknown>) =>
    describeSuggestion({ id: 'c', tool, args }, 'EUR').lines;

  it('an expense, in the currency it was paid in', () => {
    expect(
      all('add_expense', {
        description: 'Falafel',
        amount: '45',
        currency: 'ILS',
        category: 'Food',
        paidBy: 'me',
        splitBetween: ['me', 'Maya'],
        spentAt: '2026-12-26T00:30:00+09:00',
      }),
    ).toEqual([
      'Falafel · ₪45.00',
      'Paid by you · split equally between you, Maya',
      'Food · Fri, Dec 25',
    ]);
  });

  it('a booking, with its code, legs and notes', () => {
    expect(
      all('add_booking', {
        type: 'FLIGHT',
        title: 'Flight home',
        provider: 'TAP',
        confirmationCode: 'K7Q2ZP',
        startLocal: '2026-12-30T17:40',
        endLocal: '2026-12-30T23:55',
        timeZone: 'Europe/Lisbon',
        location: 'LIS',
        address: 'Alameda das Comunidades',
        price: '120',
        currency: 'USD',
        travellers: 2,
        bookingUrl: 'https://tap.example',
        notes: 'Two bags',
        segments: [
          {
            carrier: 'TP',
            number: '1395',
            fromCode: 'LIS',
            toCode: 'TLV',
            departLocal: '2026-12-30T17:40',
            arriveLocal: '2026-12-31T00:55',
            arriveTz: 'Asia/Jerusalem',
          },
        ],
      }),
    ).toEqual([
      'Flight home · TAP',
      'Flight · LIS · $120.00',
      'TP 1395 · LIS – TLV · Wed, Dec 30 · 17:40 – Thu, Dec 31 · 00:55 (Jerusalem time)',
      'Code K7Q2ZP · 2 travellers · Times are Lisbon time',
      'Alameda das Comunidades',
      'https://tap.example',
      'Two bags',
    ]);
  });

  it("and doesn't break on something that isn't a currency", () => {
    expect(all('add_expense', { description: 'Tea', amount: '3', currency: 'US$' })[0]).toBe(
      'Tea · 3 US$',
    );
  });

  it('a proposal, with its description', () => {
    expect(all('propose_activity', { title: 'Sail', description: 'Bring a coat' })).toEqual([
      'Sail',
      'For the group to vote on',
      'Bring a coat',
    ]);
  });
});

describe('a corrected suggestion', () => {
  const taxi = (amount: string) => ({
    id: 'card-1',
    tool: 'add_expense' as const,
    args: { description: 'Taxi', amount },
  });
  const talk = (state?: 'saved'): ChatMessage[] => [
    { role: 'user', text: 'Add a taxi' },
    { role: 'assistant', text: 'Here.', suggestions: [{ ...taxi('18'), state }] },
    { role: 'user', text: 'Make it 20' },
    { role: 'assistant', text: '' },
  ];
  const next = { type: 'suggestion' as const, replaces: 1, ...taxi('20') };

  it('folds away the earlier one, unless it was added', () => {
    const after = withEvent(talk(), next);
    expect(after[1]!.suggestions![0]!.state).toBe('replaced');
    expect(after[3]!.suggestions![0]!.state).toBeUndefined();
    expect(withEvent(talk('saved'), next)[1]!.suggestions![0]!.state).toBe('saved');
  });

  it('leaves a second expense of the same name beside the first', () => {
    const second = withEvent(talk(), { type: 'suggestion', ...taxi('20') });
    expect(conversationOf(second, 'EUR').cards.map((c) => c.state)).toEqual(['waiting', 'waiting']);
    const wrong = withEvent(talk(), { ...next, replaces: 7 });
    expect(wrong[1]!.suggestions![0]!.state).toBeUndefined();
  });

  it('is found by its place among the last 20 cards', () => {
    const many: ChatMessage[] = [
      {
        role: 'assistant',
        text: '',
        suggestions: Array.from({ length: 21 }, (_, i) => ({ ...taxi(`${i}`), id: `card-${i}` })),
      },
      { role: 'assistant', text: '' },
    ];
    expect(conversationOf(many, 'EUR').cards[0]!.what).toBe('Add expense: Taxi · €1.00');
    const folded = withEvent(many, next)[0]!.suggestions!.filter((s) => s.state === 'replaced');
    expect(folded.map((s) => s.id)).toEqual(['card-1']);
  });

  it('leaves one that may have been added after a failed Confirm', () => {
    const failed = talk();
    Object.assign(failed[1]!.suggestions![0]!, confirmFailed(new Error('Dropped')));
    const after = withEvent(failed, next);
    expect(after[1]!.suggestions![0]!.state).toBeUndefined();
    expect(conversationOf(after, 'EUR').cards.map((c) => c.state)).toEqual(['unsure', 'waiting']);
    failed[1]!.suggestions![0]!.state = 'dismissed';
    expect(conversationOf(failed, 'EUR').cards[0]!.state).toBe('unsure');
  });

  it('is sent with the next question, with what became of it', () => {
    expect(conversationOf(talk('saved'), 'EUR').cards).toEqual([
      { what: 'Add expense: Taxi · €18.00', state: 'added' },
    ]);
    expect(conversationOf(withEvent(talk(), next), 'EUR').cards.map((c) => c.state)).toEqual([
      'dismissed',
      'waiting',
    ]);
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
    expect(failedQuestion([...talk, { role: 'assistant', text: 'Ha', stopped: true }])).toBe('Two');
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

  it('tells a refused Confirm from one that may have been saved', async () => {
    const card = { id: 'c', tool: 'add_expense' as const, args: {} };
    const failing = async (status: number) =>
      clientFor(new Response('{"error":"No"}', { status }))
        .client.confirmSuggestion('t1', card)
        .catch(confirmFailed);
    expect(await failing(400)).toEqual({ state: undefined, error: 'No' });
    expect(await failing(409)).toMatchObject({ error: 'No', unsure: true });
    expect(await failing(502)).toMatchObject({ unsure: true });
  });

  it('streams an answer from its own address', async () => {
    const { client, calls } = clientFor(
      new Response(
        events({ type: 'text', text: 'Hi' }, { type: 'done', inputTokens: 1, outputTokens: 1 }),
      ),
    );
    const got: string[] = [];
    await client.ask('t1', 'Hello?', { history: [], cards: [] }, (e) => got.push(e.type));
    expect(got).toEqual(['text', 'done']);
    expect(calls[0]!.url).toBe('https://api.example/api/trips/t1/assistant/ask');
  });

  it('fails when the connection drops before the answer is complete', async () => {
    const { client } = clientFor(new Response(events({ type: 'text', text: 'Hal' })));
    await expect(
      client.ask('t1', 'Hello?', { history: [], cards: [] }, () => undefined),
    ).rejects.toThrow(/Couldn't reach Ogdan/);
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
