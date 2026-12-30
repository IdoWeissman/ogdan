import type { Env } from '../config.js';
import type { Db } from '../db.js';

/** Claude can be asked: there's a key, or the prepared answers stand in for it. */
export const assistantEnabled = (env: Pick<Env, 'ANTHROPIC_API_KEY' | 'ASSISTANT_DRIVER'>) =>
  env.ASSISTANT_DRIVER === 'demo' || Boolean(env.ANTHROPIC_API_KEY);

/** Counts what people ask the AI, a day (UTC) at a time, against their own limit and the site's. */
const today = () => new Date(new Date().toISOString().slice(0, 10));

/** How many more questions someone may ask today. */
export async function questionsLeft(
  db: Db,
  env: Pick<Env, 'ASSISTANT_DAILY_QUESTIONS' | 'ASSISTANT_SITE_DAILY_QUESTIONS'>,
  userId: string,
): Promise<number> {
  const day = today();
  const [mine, site] = await Promise.all([
    db.assistantUsage.findUnique({ where: { day_userId: { day, userId } } }),
    db.assistantUsage.aggregate({ where: { day }, _sum: { questions: true } }),
  ]);
  return Math.max(
    0,
    Math.min(
      env.ASSISTANT_DAILY_QUESTIONS - (mine?.questions ?? 0),
      env.ASSISTANT_SITE_DAILY_QUESTIONS - (site._sum.questions ?? 0),
    ),
  );
}

/** Counts a question; call what it gives with the tokens the answer took. */
export async function countQuestion(db: Db, userId: string) {
  const day = today();
  await db.assistantUsage.upsert({
    where: { day_userId: { day, userId } },
    create: { day, userId, questions: 1 },
    update: { questions: { increment: 1 } },
  });
  return (tokens: { inputTokens: number; outputTokens: number }) =>
    db.assistantUsage.update({
      where: { day_userId: { day, userId } },
      data: {
        inputTokens: { increment: tokens.inputTokens },
        outputTokens: { increment: tokens.outputTokens },
      },
    });
}
