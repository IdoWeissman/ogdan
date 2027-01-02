import { describe, expect, it, vi } from 'vitest';
import {
  suggestBackups as suggestOrLimit,
  suggestionsAi,
  SUGGESTIONS,
  type BackupQuestion,
} from '../src/assistant/suggestBackups.js';
import { loadEnv } from '../src/config.js';

const suggestBackups = async (...args: Parameters<typeof suggestOrLimit>) => {
  const got = await suggestOrLimit(...args);
  if (got === 'limit') throw new Error('Nothing here reaches the limit');
  return got;
};
const question: BackupQuestion = {
  destination: 'Lisbon, Portugal',
  date: '2027-06-01',
  time: '14:30',
  plan: { title: 'Walk', location: 'Belém', notes: null, durationMinutes: 90 },
  people: 4,
  weather: 'RAIN',
  stay: 'Alfama',
  sameDay: ['19:00 Dinner (Baixa)'],
  taken: ['Walk', 'MAAT museum'],
  wishes: null,
};
const idea = (title: string, rest = {}) => ({
  title,
  why: 'It is indoors.',
  location: 'Belém',
  durationMinutes: 60,
  place: 'National Coach Museum',
  ...rest,
});
/** An AI that gives this answer, and what it was asked. */
const aiSaying = (text: string, stop_reason = 'end_turn') => {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) =>
    Response.json({
      id: 'm',
      type: 'message',
      role: 'assistant',
      model: 'm',
      stop_reason,
      usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: 'text', text }],
    }),
  );
  return {
    fetch,
    ai: { apiKey: 'k', allow: async () => true, model: 'm', fetch: fetch as never },
    asked: () => JSON.parse(String(fetch.mock.calls[0]![1]!.body)),
  };
};
const says = (...suggestions: unknown[]) => aiSaying(JSON.stringify({ suggestions }));

describe('suggestBackups', () => {
  it('tells the AI the day, hour, weather and what is taken, and the language to write in', async () => {
    const { ai, asked } = says(idea('Coach Museum'));
    expect(await suggestBackups(ai, question, 'he')).toEqual([idea('Coach Museum')]);
    const text = asked().messages[0].content[0].text as string;
    expect(text).toMatch(/^Write in Hebrew\./);
    for (const said of ['Tuesday 2027-06-01', '14:30', 'RAIN', 'MAAT museum', '19:00 Dinner'])
      expect(text).toContain(said);
  });

  it('says what they feel like, in words, and nothing when they didn’t say', async () => {
    const { ai, asked, fetch } = says(idea('A'));
    const wishes = { kinds: ['FOOD' as const, 'KIDS' as const], note: 'not too expensive' };
    await suggestBackups(ai, { ...question, wishes }, 'en');
    const text = asked().messages[0].content[0].text as string;
    for (const said of ['food and drink', 'good for children', 'not too expensive'])
      expect(text).toContain(said);
    await suggestBackups(ai, question, 'en');
    const second = JSON.parse(String(fetch.mock.calls[1]![1]!.body));
    expect(second.messages[0].content[0].text).not.toContain('wishes');
  });

  it('asks nothing once the day’s limit is reached', async () => {
    const { ai, fetch } = says(idea('A'));
    const none = { ...ai, allow: async () => false };
    expect(await suggestOrLimit(none, question, 'en')).toBe('limit');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends little of what people typed at length', async () => {
    const { ai, asked } = says(idea('A'));
    const long = 'x'.repeat(50_000);
    const plan = { ...question.plan, title: long, notes: long, location: long };
    const taken = Array.from({ length: 500 }, () => long);
    const wishes = { kinds: [], note: long };
    await suggestBackups(ai, { ...question, plan, sameDay: taken, taken, wishes }, 'en');
    expect(asked().messages[0].content[0].text.length).toBeLessThan(40_000);
  });

  it('leaves out what is taken, repeated or malformed, and keeps two more than are shown', async () => {
    const { ai } = says(
      idea('maat museum '),
      idea('A'),
      idea('a'),
      idea(''),
      { title: 'No reason' },
      idea('B', { location: ' ', durationMinutes: 3, place: '' }),
      ...['C', 'D', 'E', 'F', 'G', 'H'].map((t) => idea(t)),
    );
    const got = await suggestBackups(ai, question, 'en');
    expect(got.map((s) => s.title)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(got[1]).toMatchObject({ location: null, durationMinutes: null, place: null });
  });

  it.each([
    ['a refusal', aiSaying('', 'refusal')],
    ['no JSON', aiSaying('Sorry')],
    ['another shape', aiSaying('{"ideas":[]}')],
  ])('gives nothing on %s', async (_what, { ai }) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await suggestBackups(ai, question, 'en')).toEqual([]);
  });
});

describe('the prepared answers', () => {
  const env = (vars: NodeJS.ProcessEnv) =>
    loadEnv({
      DATABASE_URL: 'postgresql://a:b@localhost:5432/c',
      JWT_SECRET: 'x'.repeat(32),
      ...vars,
    });

  it('come in both languages, and others when asked again', async () => {
    const ai = suggestionsAi(env({ ASSISTANT_DRIVER: 'demo' }), async () => true)!;
    for (const locale of ['en', 'he'] as const) {
      const first = await suggestBackups(ai, question, locale);
      expect(first.length).toBeGreaterThan(SUGGESTIONS);
      const taken = first.slice(0, SUGGESTIONS).map((s) => s.title);
      const more = await suggestBackups(ai, { ...question, taken }, locale);
      expect(more.length).toBeGreaterThan(0);
      expect(more.some((s) => taken.includes(s.title))).toBe(false);
    }
  });

  it('fit what was asked for', async () => {
    const ai = suggestionsAi(env({ ASSISTANT_DRIVER: 'demo' }), async () => true)!;
    const wishes = { kinds: ['SHOWS' as const], note: null };
    const got = await suggestBackups(ai, { ...question, wishes }, 'en');
    expect(got.map((s) => s.title)).toEqual(['Fado in Chiado']);
  });

  it('is off without a key', () => {
    expect(suggestionsAi(env({}), async () => true)).toBeNull();
    expect(
      suggestionsAi(env({ ANTHROPIC_API_KEY: 'k', ASSISTANT_MODEL: 'm' }), async () => true)?.model,
    ).toBe('m');
  });
});
