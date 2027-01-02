import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { countTokens, questionsLeft, takeAi } from '../src/assistant/usage.js';
import { createDb, type Db } from '../src/db.js';

const limits = {
  ASSISTANT_DAILY_QUESTIONS: 3,
  ASSISTANT_SITE_DAILY_QUESTIONS: 5,
  AI_DAILY_READS: 2,
  AI_SITE_DAILY_READS: 3,
  AI_DAILY_PLACE_IMPORTS: 1,
  AI_SITE_DAILY_PLACE_IMPORTS: 3,
};
let db: Db;
let users: string[] = [];

beforeAll(async () => {
  db = createDb(process.env.DATABASE_URL!);
  const made = await Promise.all(
    ['a', 'b'].map((n) =>
      db.user.create({ data: { email: `ai-limits-${n}@example.com`, name: n, passwordHash: 'x' } }),
    ),
  );
  users = made.map((u) => u.id);
});
beforeEach(async () => {
  await db.assistantUsage.deleteMany({});
  await db.aiSiteUsage.deleteMany({});
});
afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.assistantUsage.deleteMany({});
  await db.aiSiteUsage.deleteMany({});
  await db.$disconnect();
});

const flood = async (userId: string, what: Parameters<typeof takeAi>[3], times = 8) =>
  (await Promise.all(Array.from({ length: times }, () => takeAi(db, limits, userId, what)))).filter(
    Boolean,
  ).length;

it('lets no more through when many are sent at once', async () => {
  expect(await flood(users[0]!, 'questions')).toBe(3);
  expect(await questionsLeft(db, limits, users[0]!)).toBe(0);
  // reading files has its own limit, and so do places
  expect(await flood(users[0]!, 'reads')).toBe(2);
  expect(await flood(users[0]!, 'imports')).toBe(1);
});

it('holds the whole site to its limit, whoever asks', async () => {
  const got = await Promise.all(users.map((u) => flood(u, 'questions')));
  expect(got[0]! + got[1]!).toBe(5);
  // one refused for the site isn't counted for the person
  const rows = await db.assistantUsage.findMany();
  expect(rows.reduce((n, r) => n + r.questions, 0)).toBe(5);
});

it('gives nothing back when an account is deleted', async () => {
  await flood(users[0]!, 'questions');
  await db.user.delete({ where: { id: users[0]! } });
  expect(await flood(users[1]!, 'questions')).toBe(2);
});

it('a limit of 0 turns it off, and tokens are added up', async () => {
  expect(await takeAi(db, { ...limits, AI_DAILY_READS: 0 }, users[1]!, 'reads')).toBe(false);
  await takeAi(db, limits, users[1]!, 'reads');
  await countTokens(db, users[1]!, { inputTokens: 7, outputTokens: 2 });
  expect(await db.assistantUsage.findFirst()).toMatchObject({ inputTokens: 7, outputTokens: 2 });
});
