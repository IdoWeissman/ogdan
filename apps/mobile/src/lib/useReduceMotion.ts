import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Tells `listen` the setting now and whenever it changes, until the screen is gone. */
function useSetting(listen: (reduce: boolean) => void) {
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (live) listen(on);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', listen);
    return () => {
      live = false;
      sub?.remove();
    };
  }, [listen]);
}

/**
 * Follows the phone's reduce-motion setting (rules §1.8). A ref, so a change doesn't re-render:
 * read it when starting an animation and jump to the end when it's on.
 */
export function useReduceMotion() {
  const reduce = useRef(false);
  const listen = useCallback((on: boolean) => {
    reduce.current = on;
  }, []);
  useSetting(listen);
  return reduce;
}

/** For motion that starts on its own: re-renders on a change, and is null until the setting is known. */
export function useMotionAllowed() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const listen = useCallback((on: boolean) => setAllowed(!on), []);
  useSetting(listen);
  return allowed;
}
