import { describe, expect, it, vi } from 'vitest';
import { confirmOnce } from '../src/assistant/confirmOnce.js';
import type { Db } from '../src/db.js';
import { ToolError } from '../src/mcp/tools.js';

/** The one table it uses, in memory. */
function fakeDb() {
  const rows = new Map<string, { done: boolean }>();
  const table = {
    deleteMany: async ({ where }: { where: { key?: string } }) =>
      where.key && rows.delete(where.key),
    createMany: async ({ data }: { data: { key: string } }) => {
      if (rows.has(data.key)) return { count: 0 };
      rows.set(data.key, { done: false });
      return { count: 1 };
    },
    findUnique: async ({ where }: { where: { userId_key: { key: string } } }) =>
      rows.get(where.userId_key.key) ?? null,
    update: async ({ where }: { where: { userId_key: { key: string } } }) =>
      rows.set(where.userId_key.key, { done: true }),
  };
  return { assistantConfirm: table } as unknown as Db;
}

describe('confirming a suggestion', () => {
  it('adds once, however often it is confirmed', async () => {
    const db = fakeDb();
    const add = vi.fn(async () => 'added');
    expect(await confirmOnce(db, 'u', 'k', add)).toEqual({ result: 'added' });
    expect(await confirmOnce(db, 'u', 'k', add)).toEqual({ result: null });
    expect(add).toHaveBeenCalledTimes(1);
    await confirmOnce(db, 'u', 'another card', add);
    expect(add).toHaveBeenCalledTimes(2);
  });

  it("doesn't run again while the first one is running", async () => {
    const db = fakeDb();
    let finish = () => {};
    const first = confirmOnce(db, 'u', 'k', () => new Promise<void>((r) => (finish = r)));
    await vi.waitFor(async () => {
      expect(await confirmOnce(db, 'u', 'k', async () => 'twice')).toBe('unknown');
    });
    finish();
    await first;
  });

  it('can be tried again after it was refused', async () => {
    const db = fakeDb();
    const add = vi.fn(async () => 'added').mockRejectedValueOnce(new ToolError('Not allowed'));
    await expect(confirmOnce(db, 'u', 'k', add)).rejects.toThrow('Not allowed');
    expect(await confirmOnce(db, 'u', 'k', add)).toEqual({ result: 'added' });
  });

  it("isn't run again when a failure may have come after it was saved", async () => {
    const db = fakeDb();
    const add = vi.fn(async () => 'added').mockRejectedValueOnce(new Error('Connection lost'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    expect(await confirmOnce(db, 'u', 'k', add)).toBe('unknown');
    expect(await confirmOnce(db, 'u', 'k', add)).toBe('unknown');
    expect(add).toHaveBeenCalledTimes(1);
  });
});
