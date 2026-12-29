import { useEffect, useState } from 'react';
import { SLOW_MS } from './documents';

/** True once something has been `working` for long enough to say that the connection is slow. */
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
