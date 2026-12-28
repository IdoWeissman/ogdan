import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { useMessages } from '../lib/language';

/** Empty / error / loading blocks — design rules §1.8. */

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border-[1.5px] border-dashed border-border-input px-6 py-10 text-center">
      <p className="text-[15px] font-semibold">{title}</p>
      <p className="text-sm text-ink-muted">{body}</p>
      {action}
    </div>
  );
}

/** Where the keyboard goes once the button that had it is gone: the part of the page it was in. */
function focusPart(part: Element | null | undefined) {
  if (!(part instanceof HTMLElement) || document.activeElement !== document.body) return;
  if (!part.hasAttribute('tabindex')) part.tabIndex = -1;
  part.focus({ preventScroll: true });
}

/** `onRetry` gives its promise back, so the button can say that it is trying. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => unknown }) {
  const t = useMessages();
  const [trying, setTrying] = useState(false);
  const [tries, setTries] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // It worked: this leaves the page, and would take the keyboard focus with it.
  useLayoutEffect(() => {
    const part = box.current?.parentElement?.closest('section, dialog, main');
    const mine = button.current;
    return () => {
      if (mine && document.activeElement === mine) queueMicrotask(() => focusPart(part));
    };
  }, []);

  async function retry() {
    if (trying) return;
    setTrying(true);
    try {
      await onRetry?.();
    } catch {
      // Still failing: said again below.
    }
    setTrying(false);
    setTries((n) => n + 1);
  }

  return (
    <div
      ref={box}
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-attention bg-attention/40 px-5 py-4"
    >
      {/* A new one after each try, so failing again is said again. */}
      <p key={tries} className="text-sm text-attention-ink">
        {message}
      </p>
      {onRetry && (
        <Button variant="secondary" ref={button} aria-busy={trying} onClick={() => void retry()}>
          {trying ? t.common.tryingAgain : t.common.tryAgain}
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-card bg-surface-muted ${className}`}
    />
  );
}
