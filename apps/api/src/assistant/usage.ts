/**
 * The AI costs money for each thing asked of it, so a day (UTC) has a limit, for each person and for
 * the whole site: "questions" to the assistant (also suggested backups), "reads" of booking and
 * insurance files, and "imports" of places. `takeAi` counts each before Claude is called for it. One can take a few calls:
 * agent.ts and claudeJson.ts limit how large it gets.
 */
import type { Env } from '../config.js';
import type { Db } from '../db.js';

/** Claude can be asked: there's a key, or the prepared answers stand in for it. */
export const assistantEnabled = (env: Pick<Env, 'ANTHROPIC_API_KEY' | 'ASSISTANT_DRIVER'>) =>
  env.ASSISTANT_DRIVER === 'demo' || Boolean(env.ANTHROPIC_API_KEY);

export type AiLimits = Pick<
  Env,
  | 'ASSISTANT_DAILY_QUESTIONS'
  | 'ASSISTANT_SITE_DAILY_QUESTIONS'
  | 'AI_DAILY_READS'
  | 'AI_SITE_DAILY_READS'
  | 'AI_DAILY_PLACE_IMPORTS'
  | 'AI_SITE_DAILY_PLACE_IMPORTS'
>;

const today = () => new Date(new Date().toISOString().slice(0, 10));

/** How many more questions someone may ask today. */
export async function questionsLeft(db: Db, env: AiLimits, userId: string): Promise<number> {
  const day = today();
  const [mine, site] = await Promise.all([
    db.assistantUsage.findUnique({ where: { day_userId: { day, userId } } }),
    db.aiSiteUsage.findUnique({ where: { day } }),
  ]);
  return Math.max(
    0,
    Math.min(
      env.ASSISTANT_DAILY_QUESTIONS - (mine?.questions ?? 0),
      env.ASSISTANT_SITE_DAILY_QUESTIONS - (site?.questions ?? 0),
    ),
  );
}

/** Each kind's limits: for one person, and for the whole site. */
const LIMITS = {
  questions: ['ASSISTANT_DAILY_QUESTIONS', 'ASSISTANT_SITE_DAILY_QUESTIONS'],
  reads: ['AI_DAILY_READS', 'AI_SITE_DAILY_READS'],
  imports: ['AI_DAILY_PLACE_IMPORTS', 'AI_SITE_DAILY_PLACE_IMPORTS'],
} as const satisfies Record<string, readonly [keyof AiLimits, keyof AiLimits]>;

class LimitReached extends Error {}

/**
 * Counts one question or read before it's asked; false when the person or the site has none left.
 * Counting and checking are one step in the database, so many sent at once can't all slip past.
 */
export async function takeAi(
  db: Db,
  env: AiLimits,
  userId: string,
  what: keyof typeof LIMITS,
): Promise<boolean> {
  const day = today();
  const [mine, site] = LIMITS[what].map((name) => env[name]) as [number, number];
  if (mine <= 0 || site <= 0) return false;
  // most of a flood ends here, without a transaction
  const before = await db.assistantUsage.findUnique({ where: { day_userId: { day, userId } } });
  if (before && before[what] >= mine) return false;
  try {
    await db.$transaction(async (tx) => {
      await tx.assistantUsage.createMany({ data: [{ day, userId }], skipDuplicates: true });
      await tx.aiSiteUsage.createMany({ data: [{ day }], skipDuplicates: true });
      const one = { [what]: { increment: 1 } };
      const user = await tx.assistantUsage.updateMany({
        where: { day, userId, [what]: { lt: mine } },
        data: one,
      });
      if (!user.count) throw new LimitReached();
      const all = await tx.aiSiteUsage.updateMany({
        where: { day, [what]: { lt: site } },
        data: one,
      });
      if (!all.count) throw new LimitReached();
    });
    return true;
  } catch (err) {
    if (err instanceof LimitReached) return false;
    throw err;
  }
}

/** Adds the tokens an answer took to the person's day. */
export async function countTokens(
  db: Db,
  userId: string,
  tokens: { inputTokens: number; outputTokens: number },
) {
  await db.assistantUsage.updateMany({
    where: { day: today(), userId },
    data: {
      inputTokens: { increment: tokens.inputTokens },
      outputTokens: { increment: tokens.outputTokens },
    },
  });
}
