import { describe, expect, it } from 'vitest';
import { runAssistant, type AssistantEvent } from '../src/assistant/agent.js';
import { demoClaude } from '../src/assistant/demo.js';
import type { SearchHit } from '../src/assistant/search.js';
import { loadEnv } from '../src/config.js';
import { defineTools } from '../src/mcp/tools.js';

const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db', JWT_SECRET: 'x'.repeat(32) };

const stay: SearchHit = {
  key: 'booking:b1',
  kind: 'BOOKING',
  sourceId: 'b1',
  title: 'Casa do Largo, Alfama',
  content: 'stay booking, confirmed\nCheck-in: 2026-12-27 14:00\nAddress: Rua dos Remédios 42',
  score: 1,
  via: ['keyword'],
};

/** Asks through the real agent loop. */
async function ask(question: string, hits: SearchHit[] = []) {
  const events: AssistantEvent[] = [];
  await runAssistant({
    apiKey: 'none',
    model: 'demo',
    fetch: demoClaude,
    trip: {
      id: '00000000-0000-4000-8000-000000000000',
      name: 'Lisbon',
      timeZone: 'Europe/Lisbon',
      today: '2026-12-27',
      startDate: '2026-12-25',
      endDate: '2026-12-30',
      viewerName: 'Ido',
      role: 'OWNER',
    },
    tools: defineTools(async () => {
      throw new Error('not used');
    }, 'u1'),
    search: async () => hits,
    history: [],
    question,
    emit: (e) => events.push(e),
  });
  return {
    text: events.map((e) => (e.type === 'text' ? e.text : '')).join(''),
    card: events.find((e) => e.type === 'suggestion'),
    sources: events.filter((e) => e.type === 'source'),
  };
}

describe('demo assistant (ASSISTANT_DRIVER=demo)', () => {
  it('answers from the search results and cites them', async () => {
    const res = await ask('Where are we staying?', [stay]);
    expect(res.text).toBe(
      "Here's what the trip has: **Casa do Largo, Alfama** [S1].\n\n- Check-in: 2026-12-27 14:00\n- Address: Rua dos Remédios 42",
    );
    expect(res.sources).toMatchObject([{ id: 'S1', path: 'bookings/b1' }]);
    expect((await ask('Any opera?')).text).toMatch(/found nothing/);
  });

  it('answers a Hebrew question in Hebrew', async () => {
    expect((await ask('איפה אנחנו ישנים?', [stay])).text).toMatch(/^זה מה שיש בטיול/);
  });

  it('suggests an expense it is asked to add', async () => {
    const res = await ask('Add an 18 euro taxi expense');
    expect(res.card).toMatchObject({
      tool: 'add_expense',
      args: { description: 'Taxi', amount: '18.00', category: 'Transport' },
    });
  });

  it('is refused in production', () => {
    expect(loadEnv(base).ASSISTANT_DRIVER).toBe('claude');
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', ASSISTANT_DRIVER: 'demo' })).toThrow(
      /not production/,
    );
  });
});
