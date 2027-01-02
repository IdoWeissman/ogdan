import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useOpenDialogs } from './dialogStack';
import { ignoreSecondTap } from '../lib/secondTap';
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
  /** A second thing, before it: View beside Undo, which stays after it. */
  also?: ToastAction;
}
/** Shows a toast; the returned function closes it early, once what it says is no longer true. */
type Push = (
  message: string,
  how?: Tone | { action: ToastAction; also?: ToastAction },
) => () => void;

const SHOW_FOR = 4000;
/** Undo needs longer to read, reach and press. */
const SHOW_ACTION_FOR = 8000;

const APPLE = /mac|iphone|ipad/i.test(navigator.platform);

const FIELD = 'input:not([type=checkbox], [type=radio]), textarea, [contenteditable]';
/** The letter where the keyboard has it, else (Hebrew) the key that is Z on a Latin one. */
const isZ = (e: KeyboardEvent) =>
  /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === 'z' : e.code === 'KeyZ';

const ToastContext = createContext<Push>(() => () => {});
/** The live region of an open dialog, with the toasts when it's the one on top. */
const DialogToastsContext = createContext<(dialog: HTMLDialogElement) => ReactNode>(() => null);

/** Between a dialog's content and its buttons: a toast never covers either. */
export const DialogToasts = ({ dialog }: { dialog: HTMLDialogElement }) =>
  useContext(DialogToastsContext)(dialog);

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
        setTimeout(() => {
          // a tap that comes too late for Undo would land on what moves into its place
          ignoreSecondTap();
          drop(id);
        }, ms),
      );
    },
    [drop],
  );
  const push = useCallback<Push>(
    (message, how = 'info') => {
      const id = Date.now() + Math.random();
      const { tone, action, also } =
        typeof how === 'string'
          ? { tone: how, action: undefined, also: undefined }
          : { tone: 'info' as const, also: undefined, ...how };
      // One at a time, so they never pile up over the page: the newest is what just happened, and
      // its Undo the one that can still be meant. An error stays until it has been read.
      setToasts((t) => [
        ...t.filter((x) => x.tone === 'error'),
        { id, message, tone, action, also },
      ]);
      dropLater(id, action ? SHOW_ACTION_FOR : SHOW_FOR);
      return () => drop(id);
    },
    [drop, dropLater],
  );

  const dialogs = useOpenDialogs();
  const top = dialogs[dialogs.length - 1];
  const undo = toasts.find((t) => t.action?.undo);
  useEffect(() => {
    // under a dialog it would change the page behind what's being done there
    if (!undo || top) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || !isZ(e)) return;
      // in a field it takes back typing
      if (e.target instanceof Element && e.target.closest(FIELD)) return;
      e.preventDefault();
      drop(undo.id);
      undo.action?.onAction();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [undo, top, drop]);

  // The page and every open dialog keep a live region of their own from the start, since a screen
  // reader can miss text that arrives together with its region. The one on top holds the toasts:
  // under a dialog they'd be dimmed, covered and not announced.
  const region = (shown: Toast[], place: string, last?: ReactNode) => (
    <div
      aria-live="polite"
      className={`pointer-events-none flex flex-col items-center gap-2 px-4 ${place}`}
    >
      {shown.map((t) => (
        <div
          key={t.id}
          data-toast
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
          {t.also && (
            <button
              type="button"
              onClick={() => {
                // people look first, then decide whether to take it back
                setToasts((all) => all.map((x) => (x.id === t.id ? { ...x, also: undefined } : x)));
                dropLater(t.id, SHOW_ACTION_FOR);
                t.also?.onAction();
              }}
              className={TOAST_BUTTON}
            >
              {t.also.label}
            </button>
          )}
          {t.action && (
            <button
              type="button"
              onClick={() => {
                drop(t.id);
                t.action?.onAction();
              }}
              aria-keyshortcuts={t.action.undo && !top ? 'Control+Z Meta+Z' : undefined}
              className={TOAST_BUTTON}
            >
              {t.action.label}
              {t.action.undo && !top && (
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
      <DialogToastsContext.Provider
        value={(d) => region(d === top ? toasts : [], 'shrink-0 has-data-toast:py-2')}
      >
        {children}
      </DialogToastsContext.Provider>
      {region(top ? [] : toasts, 'fixed inset-x-0 z-50 bottom-(--toast-bottom)', notice)}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
