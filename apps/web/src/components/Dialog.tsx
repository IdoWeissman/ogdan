import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { dialogOpened } from './dialogStack';
import { Button } from './Button';
import { CloseIcon } from './Icons';
import { PortalContainerContext } from './PortalContainer';
import { DialogToasts } from './Toast';
import { useMessages } from '../lib/language';
import { ignoreSecondTap } from '../lib/secondTap';

interface DialogProps {
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Full-screen sheet on phones, centered card from `sm` up. */
  wide?: boolean;
  /** Two-pane flows (e.g. reviewing imported bookings). */
  extraWide?: boolean;
  /** The actions, on the bottom edge outside the scrolling part, so they never cover it. */
  footer?: ReactNode;
  /** Something was typed: Cancel, Esc, the backdrop and Close ask before throwing it away. */
  dirty?: boolean;
  /** That question, when what's lost wasn't all typed. */
  discardAsk?: string;
  /** It is being saved: closing asks nothing then (`onClose` decides), but leaving the page still does. */
  saving?: boolean;
  /** Why the last try failed: stays over the question about discarding. */
  error?: string | null;
  /** Set while the browser's Back waits for the same question (react-router's blocked `useBlocker`). */
  leaving?: { proceed: () => void; reset: () => void } | null;
  /** Where focus goes on closing when what opened it is gone (its row was deleted, a menu item). */
  returnFocus?: () => HTMLElement | null | undefined;
  /** The id of what it says, for a question read out as it opens. */
  describedBy?: string;
}

const FOOTER =
  'flex flex-wrap items-center justify-end gap-3 border-t border-border bg-surface px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]';

const CloseContext = createContext<() => void>(() => undefined);

/** Only in a dialog's `footer`: its Cancel closes it the way Esc does, so it asks first once something was typed. */
export function CancelButton({ disabled, label }: { disabled?: boolean; label?: string }) {
  const t = useMessages();
  return (
    <Button variant="secondary" onClick={useContext(CloseContext)} disabled={disabled}>
      {label ?? t.common.cancel}
    </Button>
  );
}

/**
 * Native <dialog>: focus trapping, Esc and backdrop come from the browser. Focus starts on the
 * content's `autoFocus`, else on Close, and goes back to what opened it.
 */
export function Dialog({ open, ...props }: DialogProps & { open: boolean }) {
  return open ? <OpenDialog {...props} /> : null;
}

function OpenDialog({
  onClose,
  title,
  children,
  wide = false,
  extraWide = false,
  footer,
  dirty = false,
  discardAsk,
  saving = false,
  error,
  leaving = null,
  returnFocus,
  describedBy,
}: DialogProps) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [container, setContainer] = useState<HTMLDialogElement | null>(null);
  const [closing, setClosing] = useState(false);
  const question = discardAsk ?? t.common.discardAsk;
  const asking = closing || !!leaving;
  const keepRef = useRef<HTMLButtonElement>(null);
  const askedFrom = useRef<HTMLElement | null>(null);
  const opener = useRef<Element | null>(null);
  const goBack = useRef(returnFocus);
  useEffect(() => {
    goBack.current = returnFocus;
  });

  // The content waits for `container`, so it mounts in a dialog that is already showing: a field
  // in one that isn't can't take `autoFocus`.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Kept from the first run: StrictMode runs this twice, and by then the dialog has the focus.
    opener.current ??= document.activeElement;
    if (!el.open) el.showModal?.();
    setContainer(el);
    ignoreSecondTap();
    const closed = dialogOpened(el);
    return () => {
      closed();
      ignoreSecondTap();
      // Once it has left the page: until then everything behind it can't be focused.
      queueMicrotask(() => {
        if (el.isConnected || document.activeElement !== document.body) return;
        const from = opener.current;
        const there = from instanceof HTMLElement && from !== document.body && from.isConnected;
        (there ? from : goBack.current?.())?.focus();
      });
    };
  }, []);
  useEffect(() => {
    if (container && !container.querySelector(':focus')) closeRef.current?.focus();
  }, [container]);

  useEffect(() => {
    if (!asking) return;
    askedFrom.current = document.activeElement as HTMLElement | null;
    keepRef.current?.focus();
  }, [asking]);

  // Reloading or closing the tab: the browser asks, in its own words.
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty]);

  const close = useCallback(() => {
    if (!dirty || saving) return onClose();
    setClosing(true);
  }, [dirty, saving, onClose]);
  const keepEditing = () => {
    setClosing(false);
    leaving?.reset();
    askedFrom.current?.focus();
  };

  return (
    <dialog
      ref={ref}
      // React passes a nested dialog's close up here too; closing that one mustn't close this one.
      onClose={(e) => {
        const el = ref.current;
        if (!el || e.target !== el) return;
        onClose();
        // Android's second Back closes it without asking: back up when it may not close now.
        setTimeout(() => {
          if (el.isConnected && !el.open) el.showModal();
        });
      }}
      // Esc: a list open inside the dialog takes it first (and marks it handled).
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.preventDefault();
        if (asking) keepEditing();
        else close();
      }}
      // The phone's back gesture asks the dialog to close without a key press.
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === ref.current && close()}
      aria-label={title}
      aria-describedby={describedBy}
      className={`m-0 h-full max-h-none w-full max-w-none bg-surface p-0 text-ink backdrop:bg-ink/40 sm:m-auto sm:h-fit sm:max-h-[90vh] sm:rounded-card sm:border sm:border-border ${
        extraWide ? 'sm:max-w-[1000px]' : wide ? 'sm:max-w-[560px]' : 'sm:max-w-[440px]'
      }`}
    >
      {container && (
        <PortalContainerContext.Provider value={container}>
          {/* Phones: full-height sheet. From sm: as tall as the content, capped at 90vh minus the 2px border so the dialog itself never scrolls; only the body does, unless large text or a low screen leaves it no room. */}
          <div className="flex h-full flex-col sm:h-auto sm:max-h-[calc(90vh-2px)]">
            <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
              <h2 className="min-w-0 text-card-title font-bold text-balance line-clamp-3 wrap-anywhere">
                <bdi dir="auto">{title}</bdi>
              </h2>
              <button
                ref={closeRef}
                type="button"
                aria-label={t.common.close}
                onClick={close}
                className="flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-muted"
              >
                <CloseIcon />
              </button>
            </header>
            {/* relative: hidden screen-reader text is positioned, and would stretch the dialog instead */}
            <div className="relative min-h-24 flex-1 overflow-y-auto p-5">{children}</div>
            <DialogToasts dialog={container} />
            {/* Keyed: reusing "Keep editing"'s button for Save would let the same click submit. */}
            {asking ? (
              <div key="ask" role="alertdialog" aria-label={question} className={FOOTER}>
                {error && <p className="w-full text-sm text-negative-ink">{error}</p>}
                <p className="me-auto text-sm font-semibold max-sm:w-full">{question}</p>
                {/* Together, so a narrow dialog moves both under the question, never one alone. */}
                <div className="flex flex-wrap justify-end gap-3">
                  <Button ref={keepRef} variant="secondary" onClick={keepEditing}>
                    {t.common.keepEditing}
                  </Button>
                  <Button variant="danger" onClick={leaving ? leaving.proceed : onClose}>
                    {t.common.discard}
                  </Button>
                </div>
              </div>
            ) : (
              footer && (
                <CloseContext.Provider key="footer" value={close}>
                  <div className={FOOTER}>{footer}</div>
                </CloseContext.Provider>
              )
            )}
          </div>
        </PortalContainerContext.Provider>
      )}
    </dialog>
  );
}
