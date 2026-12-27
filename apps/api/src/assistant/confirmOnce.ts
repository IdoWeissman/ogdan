import type { Db } from '../db.js';

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Runs a confirmed suggestion once per key, so confirming again after a dropped connection doesn't
 * add a second expense. A repeat gets `{ result: null }`, or 'running' while the first one hasn't
 * finished. A run that fails gives the key back, so the user can try again.
 */
export async function confirmOnce(
  db: Db,
  userId: string,
  key: string,
  run: () => Promise<unknown>,
): Promise<{ result: unknown } | 'running'> {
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
    return earlier?.done ? { result: null } : 'running';
  }
  let result: unknown;
  try {
    result = await run();
  } catch (err) {
    await db.assistantConfirm.deleteMany({ where: { userId, key } });
    throw err;
  }
  await db.assistantConfirm.update({ where, data: { done: true } });
  return { result };
}
