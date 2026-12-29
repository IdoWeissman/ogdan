import { useEffect, useState } from 'react';
import { SLOW_MS } from './shared';

/** The website's hook, on the app's own React: they can't share one. True once something has been `working` for long enough to say that the connection is slow. */
export function useSlow(working: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!working) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [working]);
  return working && slow;
}
