/**
 * The AI costs money for each thing asked of it, so a day (UTC) has a limit, for each person and for
 * the whole site: "questions" to the assistant (also suggested backups), and "reads" of booking and
 * insurance files. `takeAi` counts each before Claude is called for it. One can take a few calls:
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
  | 'PLACE_SITE_DAILY_CHECKS'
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

class LimitReached extends Error {}

/**
 * Counts one question or read before it's asked; false when the person or the site has none left.
 * Counting and checking are one step in the database, so many sent at once can't all slip past.
 */
export async function takeAi(
  db: Db,
  env: AiLimits,
  userId: string,
  what: 'questions' | 'reads',
): Promise<boolean> {
  const day = today();
  const [mine, site] =
    what === 'questions'
      ? [env.ASSISTANT_DAILY_QUESTIONS, env.ASSISTANT_SITE_DAILY_QUESTIONS]
      : [env.AI_DAILY_READS, env.AI_SITE_DAILY_READS];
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

/**
 * Counts suggested places before Google is asked about them; false when the site has too few left
 * today. Only the site has a limit: a person's is that of the questions that lead to them.
 */
export async function takePlaceChecks(
  db: Db,
  env: Pick<Env, 'PLACE_SITE_DAILY_CHECKS'>,
  n: number,
): Promise<boolean> {
  const day = today();
  await db.aiSiteUsage.createMany({ data: [{ day }], skipDuplicates: true });
  const { count } = await db.aiSiteUsage.updateMany({
    where: { day, placeChecks: { lte: env.PLACE_SITE_DAILY_CHECKS - n } },
    data: { placeChecks: { increment: n } },
  });
  return count > 0;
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
