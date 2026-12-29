import { badInput } from '../graphql/errors.js';
import { isDemoAccount } from './demo.js';

const WINDOW = 15 * 60_000;
/** Wrong passwords for one email from one address before it has to wait. */
export const WRONG_FROM_ONE_ADDRESS = 5;
/** Wrong passwords for one email from everywhere: someone guessing from many addresses. */
export const WRONG_FROM_ANYWHERE = 20;
/** Counters kept; past it the oldest go, so made-up emails can't fill the memory. */
const MAX_COUNTERS = 100_000;

/**
 * Slows down password guessing, held in memory (one API instance), over a sliding 15 minutes. The
 * lower limit counts one address, so a stranger's wrong guesses don't lock the owner out at once.
 * Unknown emails count too, or the limit would tell which ones have an account.
 */
export function createPasswordLimiter(windowMs = WINDOW) {
  const wrong = new Map<string, number[]>();
  const recent = (key: string, now: number) => {
    const times = (wrong.get(key) ?? []).filter((t) => t > now - windowMs);
    if (times.length) wrong.set(key, times);
    else wrong.delete(key);
    return times;
  };
  const clean = (email: string) => email.trim().toLowerCase();
  const anywhere = (email: string) => clean(email);
  const oneAddress = (email: string, address: string) => `${clean(email)} ${address}`;
  const forget = (key: string, at: number) => {
    const times = wrong.get(key) ?? [];
    const i = times.indexOf(at);
    if (i >= 0) times.splice(i, 1);
  };

  return {
    /**
     * Runs a password check, or refuses to. The attempt counts from the start, so many sent at the
     * same moment can't all slip past, and stops counting when the password was right.
     */
    async check(
      { email, address = '' }: { email: string; address?: string | undefined },
      verify: () => Promise<boolean>,
      now = Date.now(),
    ): Promise<boolean> {
      // Everyone knows the Demo account's password: a limit would only let one visitor lock out the rest.
      if (isDemoAccount(email)) return verify();
      const here = oneAddress(email, address);
      const everywhere = anywhere(email);
      if (
        recent(here, now).length >= WRONG_FROM_ONE_ADDRESS ||
        recent(everywhere, now).length >= WRONG_FROM_ANYWHERE
      )
        throw badInput('Too many wrong passwords. Wait 15 minutes, or reset your password.');
      for (const key of [here, everywhere]) wrong.set(key, [...(wrong.get(key) ?? []), now]);
      for (const oldest of wrong.keys()) {
        if (wrong.size <= MAX_COUNTERS) break;
        wrong.delete(oldest);
      }
      let right = false;
      try {
        right = await verify();
        return right;
      } finally {
        if (right) {
          wrong.delete(here);
          forget(everywhere, now);
        }
      }
    },
    /** After a password reset, its owner can sign in at once. */
    clear(email: string) {
      for (const key of [...wrong.keys()])
        if (key === anywhere(email) || key.startsWith(`${clean(email)} `)) wrong.delete(key);
    },
  };
}

export type PasswordLimiter = ReturnType<typeof createPasswordLimiter>;
