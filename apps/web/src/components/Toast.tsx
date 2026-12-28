import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useMessages } from '../lib/language';
import { useMediaQuery } from '../lib/useMediaQuery';
import { useOpenDialogs, usePanelOpen } from './dialogStack';
import { CloseIcon } from './Icons';

type Tone = 'info' | 'error';
/** "Undo" and the like: one thing the toast can do. */
interface ToastAction {
  label: string;
  onAction: () => void;
}
interface Toast {
  id: number;
  message: string;
  tone: Tone;
  action?: ToastAction;
  /** Stays until its action or its close button is pressed; called for the close button. */
  onDismiss?: () => void;
}
/** Shows a toast; the returned function closes it early, once what it says is no longer true. */
type Push = (
  message: string,
  how?: Tone | { action: ToastAction; onDismiss?: () => void },
) => () => void;

const SHOW_FOR = 4000;
/** Undo needs longer to read, reach and press. */
const SHOW_ACTION_FOR = 8000;
/** Tailwind's `xl`: from here a centred toast and the assistant's side panel don't overlap. */
const FITS_BESIDE_PANEL = '(min-width: 1280px)';

/** Stays until it is answered, instead of closing by itself. */
const stays = (t: Toast) => !!t.onDismiss;
/** Reading or reaching for its action stops the clock. */
const canPause = (t: Toast) => !!t.action && !stays(t);

const ToastContext = createContext<Push>(() => () => {});

export function ToastProvider({ children }: { children: ReactNode }) {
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
      const toast: Toast =
        typeof how === 'string'
          ? { id, message, tone: how }
          : { id, message, tone: 'info', ...how };
      // One at a time, so they never pile up over the page: the newest is what just happened, and
      // its Undo the one that can still be meant. An error stays until it has been read, and one
      // with a close button until it is answered.
      setToasts((t) => [...t.filter((x) => x.tone === 'error' || stays(x)), toast]);
      if (!stays(toast)) dropLater(id, toast.action ? SHOW_ACTION_FOR : SHOW_FOR);
      return () => drop(id);
    },
    [drop, dropLater],
  );

  // The page and every open dialog keep a live region of their own from the start, since a screen
  // reader can miss text that arrives together with its region. The one on top holds the toasts:
  // under a dialog they'd be dimmed, covered and not announced.
  const dialogs = useOpenDialogs();
  const top = dialogs[dialogs.length - 1];
  const words = useMessages();
  const region = (shown: Toast[]) => (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6"
    >
      {shown.map((t) => (
        <div
          key={t.id}
          onPointerEnter={() => canPause(t) && hold(t.id)}
          onPointerLeave={() => canPause(t) && dropLater(t.id, SHOW_FOR)}
          onFocus={() => canPause(t) && hold(t.id)}
          onBlur={() => canPause(t) && dropLater(t.id, SHOW_FOR)}
          className={`pointer-events-auto flex items-center gap-2 rounded-control ps-4 text-sm font-medium shadow-popover ${
            t.action ? 'pe-1' : 'pe-4'
          } ${t.tone === 'error' ? 'bg-negative-ink text-white' : 'bg-sign text-white'}`}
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
              className="min-h-11 min-w-11 shrink-0 rounded-control px-3 font-bold underline underline-offset-2 hover:bg-sign-raised focus-visible:outline-white"
            >
              {t.action.label}
            </button>
          )}
          {t.onDismiss && (
            <button
              type="button"
              aria-label={words.common.close}
              onClick={() => {
                drop(t.id);
                t.onDismiss?.();
              }}
              className="-ms-2 flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-sign-raised focus-visible:outline-white"
            >
              <CloseIcon size={16} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
  // One that stays waits until dialogs are closed, and the assistant where they don't both fit:
  // it would cover their buttons. Added only then, so that a screen reader announces it.
  const besidePanel = useMediaQuery(FITS_BESIDE_PANEL);
  const covers = usePanelOpen() && !besidePanel;
  const closingThemselves = toasts.filter((t) => !stays(t));
  return (
    <ToastContext.Provider value={push}>
      {children}
      {region(top ? [] : covers ? closingThemselves : toasts)}
      {dialogs.map((d) => createPortal(region(d === top ? closingThemselves : []), d, keyOf(d)))}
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
