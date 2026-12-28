import { useEffect, useSyncExternalStore } from 'react';

/**
 * What the new version message waits for besides dialogs: its Refresh would throw away text that
 * isn't saved, and it must not cover the buttons of a panel or repeat the ones of an error screen.
 */
let holds = 0;
const listeners = new Set<() => void>();
const change = (by: number) => {
  holds += by;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Keeps the new version message away while `active`, e.g. while a form has unsaved text. */
export function useHoldNotice(active: boolean) {
  useEffect(() => {
    if (!active) return;
    change(1);
    return () => change(-1);
  }, [active]);
}

export const useNoticeHeld = () => useSyncExternalStore(subscribe, () => holds > 0);
