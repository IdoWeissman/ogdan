import type { Db } from '../db.js';
import { ToolError } from '../mcp/tools.js';

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Runs a confirmed suggestion once per key, so confirming again after a dropped connection doesn't
 * add a second expense. A repeat gets `{ result: null }`. A refusal (ToolError: nothing was written)
 * gives the key back, so the user can try again. After any other failure, or while the first one
 * is running, it may or may not be saved: 'unknown', and it isn't run again.
 */
export async function confirmOnce(
  db: Db,
  userId: string,
  key: string,
  run: () => Promise<unknown>,
): Promise<{ result: unknown } | 'unknown'> {
  await db.assistantConfirm.deleteMany({
    where: { userId, createdAt: { lt: new Date(Date.now() - KEEP_MS) } },
  });
  const { count } = await db.assistantConfirm.createMany({
    data: { userId, key },
    skipDuplicates: true,
  });
  const where = { userId_key: { userId, key } };
  if (count === 0) {
    const earlier = await db.assistantConfirm.findUnique({ where });
    return earlier?.done ? { result: null } : 'unknown';
  }
  let result: unknown;
  try {
    result = await run();
  } catch (err) {
    if (!(err instanceof ToolError)) {
      console.error('Confirming a suggestion failed', err);
      return 'unknown';
    }
    await db.assistantConfirm.deleteMany({ where: { userId, key } });
    throw err;
  }
  await db.assistantConfirm.update({ where, data: { done: true } });
  return { result };
}
