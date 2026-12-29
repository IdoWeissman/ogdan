import { describe, expect, it } from 'vitest';
import {
  createPasswordLimiter,
  WRONG_FROM_ANYWHERE,
  WRONG_FROM_ONE_ADDRESS,
} from '../src/auth/passwordLimiter.js';
import { DEMO_EMAIL } from '../src/auth/demo.js';

const T0 = Date.parse('2027-05-16T09:00:00Z');
const MIN = 60_000;
const wrong = async () => false;
const right = async () => true;
const shir = (address: string) => ({ email: 'shir@example.com', address });

describe('password limiter', () => {
  it('stops after 5 wrong passwords from one address, even for the right one, until 15 minutes pass', async () => {
    const limiter = createPasswordLimiter();
    for (let i = 0; i < WRONG_FROM_ONE_ADDRESS; i++)
      expect(await limiter.check(shir('a'), wrong, T0 + i)).toBe(false);
    await expect(limiter.check(shir('a'), right, T0 + 14 * MIN)).rejects.toThrow(/Too many/);
    expect(await limiter.check(shir('a'), right, T0 + 16 * MIN)).toBe(true);
  });

  it('counts each account on its own, ignoring case, and lets its owner in from elsewhere', async () => {
    const limiter = createPasswordLimiter();
    for (let i = 0; i < WRONG_FROM_ONE_ADDRESS; i++)
      await limiter.check({ email: ' Shir@Example.com', address: 'a' }, wrong, T0);
    await expect(limiter.check(shir('a'), right, T0)).rejects.toThrow(/Too many/);
    expect(await limiter.check({ email: 'noa@example.com', address: 'a' }, right, T0)).toBe(true);
    expect(await limiter.check(shir('b'), right, T0)).toBe(true);
  });

  it('stops guesses spread over many addresses', async () => {
    const limiter = createPasswordLimiter();
    for (let i = 0; i < WRONG_FROM_ANYWHERE; i++) await limiter.check(shir(`${i}`), wrong, T0);
    await expect(limiter.check(shir('new'), wrong, T0)).rejects.toThrow(/Too many/);
  });

  it('counts guesses sent at the same moment', async () => {
    const limiter = createPasswordLimiter();
    const sent = await Promise.allSettled(
      Array.from({ length: 50 }, () => limiter.check(shir('a'), wrong, T0)),
    );
    expect(sent.filter((r) => r.status === 'fulfilled')).toHaveLength(WRONG_FROM_ONE_ADDRESS);
  });

  it('forgets wrong ones after a right one or a reset', async () => {
    const limiter = createPasswordLimiter();
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < WRONG_FROM_ONE_ADDRESS - 1; i++)
        await limiter.check(shir('a'), wrong, T0);
      expect(await limiter.check(shir('a'), right, T0)).toBe(true);
    }
    for (let i = 0; i < WRONG_FROM_ONE_ADDRESS; i++) await limiter.check(shir('b'), wrong, T0);
    limiter.clear('shir@example.com');
    expect(await limiter.check(shir('b'), right, T0)).toBe(true);
  });

  it('stays fast when flooded with made-up emails', async () => {
    const limiter = createPasswordLimiter();
    const start = performance.now();
    for (let i = 0; i < 60_000; i++)
      await limiter.check({ email: `x${i}@example.com`, address: 'a' }, wrong, T0);
    expect(performance.now() - start).toBeLessThan(5_000);
  });

  it('never locks the shared Demo account', async () => {
    const limiter = createPasswordLimiter();
    for (let i = 0; i < 30; i++)
      await limiter.check({ email: DEMO_EMAIL, address: 'a' }, wrong, T0);
    expect(await limiter.check({ email: DEMO_EMAIL, address: 'a' }, right, T0)).toBe(true);
  });
});
