import { useEffect, useRef } from 'react';
import { useMessages } from '../lib/language';
import { refreshPage, useNewVersion } from '../lib/newVersion';
import { useNoticeHeld } from '../lib/noticeHold';
import { useOpenDialogs } from './dialogStack';
import { CloseIcon } from './Icons';
import { TOAST_BUTTON, TOAST_PLATE } from './toastStyle';

/**
 * Tells someone whose tab runs an old version of the site that a new one is out (rules §2 · 20).
 * It sits under the toasts, so nothing else moves its Refresh, and stays until it is answered. It
 * never refreshes by itself, and waits while a dialog is open or something typed isn't saved.
 */
export function NewVersionNotice() {
  const { waiting, dismiss } = useNewVersion();
  const held = useNoticeHeld();
  const dialogs = useOpenDialogs();
  if (!waiting || held || dialogs.length > 0) return null;
  return <Message onClose={dismiss} />;
}

function Message({ onClose }: { onClose: () => void }) {
  const t = useMessages();
  const plate = useRef<HTMLDivElement>(null);
  /** What had the focus before it came in here, to give it back. */
  const cameFrom = useRef<HTMLElement | null>(null);

  // The page gets that much longer, so its last buttons can be scrolled clear (styles.css).
  useEffect(() => {
    const el = plate.current;
    const root = document.documentElement;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      root.style.setProperty('--notice-height', `${el.offsetHeight}px`),
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--notice-height');
    };
  }, []);

  const close = () => {
    const back = cameFrom.current?.isConnected ? cameFrom.current : document.getElementById('main');
    onClose();
    back?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={plate}
      onFocus={(e) => {
        const from = e.relatedTarget;
        if (from instanceof HTMLElement && !e.currentTarget.contains(from)) cameFrom.current = from;
      }}
      onKeyDown={(e) => e.key === 'Escape' && close()}
      className={`${TOAST_PLATE} bg-sign pe-1`}
    >
      <p role="status" className="min-w-0 py-3">
        {t.update.available}
      </p>
      <button type="button" onClick={refreshPage} className={TOAST_BUTTON}>
        {t.update.refresh}
      </button>
      <button
        type="button"
        aria-label={t.common.close}
        onClick={close}
        className="-ms-2 flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-sign-raised focus-visible:-outline-offset-2 focus-visible:outline-white"
      >
        <CloseIcon size={16} />
      </button>
    </div>
  );
}
