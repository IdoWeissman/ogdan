import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useOpenDialogs } from './dialogStack';
import { TOAST_BUTTON, TOAST_PLATE } from './toastStyle';

type Tone = 'info' | 'error';
/** "Undo" and the like: one thing the toast can do. */
interface ToastAction {
  label: string;
  onAction: () => void;
  /** It takes back what was just done: Ctrl+Z (⌘Z) does it too, from anywhere on the page. */
  undo?: boolean;
}
interface Toast {
  id: number;
  message: string;
  tone: Tone;
  action?: ToastAction;
}
/** Shows a toast; the returned function closes it early, once what it says is no longer true. */
type Push = (message: string, how?: Tone | { action: ToastAction }) => () => void;

const SHOW_FOR = 4000;
/** Undo needs longer to read, reach and press. */
const SHOW_ACTION_FOR = 8000;

const APPLE = /mac|iphone|ipad/i.test(navigator.platform);

const ToastContext = createContext<Push>(() => () => {});

/** `notice` sits under the page's toasts and never moves for them (NewVersionNotice). */
export function ToastProvider({ children, notice }: { children: ReactNode; notice?: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const drop = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);
  const hold = useCallback((id: number) => clearTimeout(timers.current.get(id)), []);
  const dropLater = useCallback(
    (id: number, ms: number) => {
      clearTimeout(timers.current.get(id));
      timers.current.set(
        id,
        setTimeout(() => drop(id), ms),
      );
    },
    [drop],
  );
  const push = useCallback<Push>(
    (message, how = 'info') => {
      const id = Date.now() + Math.random();
      const { tone, action } =
        typeof how === 'string'
          ? { tone: how, action: undefined }
          : { tone: 'info' as const, ...how };
      // One at a time, so they never pile up over the page: the newest is what just happened, and
      // its Undo the one that can still be meant. An error stays until it has been read.
      setToasts((t) => [...t.filter((x) => x.tone === 'error'), { id, message, tone, action }]);
      dropLater(id, action ? SHOW_ACTION_FOR : SHOW_FOR);
      return () => drop(id);
    },
    [drop, dropLater],
  );

  const undo = toasts.find((t) => t.action?.undo);
  useEffect(() => {
    if (!undo) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.code !== 'KeyZ') return;
      // in a field it takes back typing
      if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable]'))
        return;
      e.preventDefault();
      drop(undo.id);
      undo.action?.onAction();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [undo, drop]);

  // The page and every open dialog keep a live region of their own from the start, since a screen
  // reader can miss text that arrives together with its region. The one on top holds the toasts:
  // under a dialog they'd be dimmed, covered and not announced.
  const dialogs = useOpenDialogs();
  const top = dialogs[dialogs.length - 1];
  /** In a dialog they sit above its buttons, on every page. */
  const region = (shown: Toast[], place: string, last?: ReactNode) => (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-4 ${place}`}
    >
      {shown.map((t) => (
        <div
          key={t.id}
          // Reading or reaching for Undo stops the clock.
          onPointerEnter={() => t.action && hold(t.id)}
          onPointerLeave={() => t.action && dropLater(t.id, SHOW_FOR)}
          onFocus={() => t.action && hold(t.id)}
          onBlur={() => t.action && dropLater(t.id, SHOW_FOR)}
          className={`${TOAST_PLATE} ${
            t.action ? 'pe-1' : 'pe-4'
          } ${t.tone === 'error' ? 'bg-negative-ink' : 'bg-sign'}`}
        >
          <p role={t.tone === 'error' ? 'alert' : 'status'} className="min-w-0 py-3">
            {t.message}
          </p>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                drop(t.id);
                t.action?.onAction();
              }}
              aria-keyshortcuts={t.action.undo ? 'Control+Z Meta+Z' : undefined}
              className={TOAST_BUTTON}
            >
              {t.action.label}
              {t.action.undo && (
                <kbd
                  aria-hidden="true"
                  className="ms-2 inline-block font-sans text-xs font-medium text-sign-ink-soft no-underline max-lg:hidden"
                >
                  {APPLE ? '⌘Z' : 'Ctrl+Z'}
                </kbd>
              )}
            </button>
          )}
        </div>
      ))}
      {last}
    </div>
  );
  return (
    <ToastContext.Provider value={push}>
      {children}
      {region(top ? [] : toasts, 'bottom-(--toast-bottom)', notice)}
      {dialogs.map((d) =>
        createPortal(region(d === top ? toasts : [], 'bottom-24 lg:bottom-6'), d, keyOf(d)),
      )}
    </ToastContext.Provider>
  );
}

const keys = new WeakMap<HTMLDialogElement, string>();
let nextKey = 0;
function keyOf(dialog: HTMLDialogElement) {
  const key = keys.get(dialog) ?? String(nextKey++);
  keys.set(dialog, key);
  return key;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
