import { useSyncExternalStore } from 'react';

/**
 * The open dialogs, the one on top last. A modal <dialog> covers and disables the rest of the page,
 * so what must stay seen and heard over it (toasts) goes inside the top one.
 */
let stack: readonly HTMLDialogElement[] = [];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const change = (next: readonly HTMLDialogElement[]) => {
  stack = next;
  notify();
};

export function dialogOpened(el: HTMLDialogElement) {
  change([...stack, el]);
  return () => change(stack.filter((d) => d !== el));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useOpenDialogs = () => useSyncExternalStore(subscribe, () => stack);

/** The trip assistant: not modal, so it isn't in the stack, but it has buttons near the bottom too. */
let panels = 0;
export function panelOpened() {
  panels++;
  notify();
  return () => {
    panels--;
    notify();
  };
}
export const usePanelOpen = () => useSyncExternalStore(subscribe, () => panels > 0);
