import { useSyncExternalStore } from 'react';

/** Subscribes to a CSS media query. Falls back to `false` where matchMedia is unavailable (tests/SSR). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () =>
      typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false,
    () => false,
  );
}

/** Tailwind's `xl`: a message centred at the bottom fits beside the docked trip assistant. */
export const useFitsBesideAssistant = () => useMediaQuery('(min-width: 1280px)');

export const useIsDesktop = () => useMediaQuery('(min-width: 768px)');
