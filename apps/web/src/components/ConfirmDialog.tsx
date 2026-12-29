import { useId, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { CancelButton, Dialog } from './Dialog';
import { useMessages } from '../lib/language';

interface Props {
  title: string;
  body: ReactNode;
  /** Why confirming failed; it stays open. */
  error?: string | null;
  confirmLabel: string;
  busy?: boolean;
  /** What the button says while it works, when that isn't deleting. */
  busyLabel?: string;
  /** Its promise keeps the dialog working until it settles: the refresh after a delete, too. */
  onConfirm: () => unknown;
  onClose: () => void;
  /** See Dialog: what to focus when the thing that opened it is gone. */
  returnFocus?: () => HTMLElement | null | undefined;
}

/** Destructive actions always ask first — design rules §1.5. */
export function ConfirmDialog({
  title,
  body,
  error,
  confirmLabel,
  busy: saving = false,
  busyLabel,
  onConfirm,
  onClose,
  returnFocus,
}: Props) {
  const t = useMessages();
  const bodyId = useId();
  const [working, setWorking] = useState(false);
  const busy = saving || working;
  async function confirm() {
    setWorking(true);
    try {
      await onConfirm();
    } finally {
      setWorking(false);
    }
  }
  // Too late to cancel: closing would look as if nothing happened, and hide a failure.
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <Dialog
      open
      onClose={close}
      title={title}
      returnFocus={returnFocus}
      describedBy={bodyId}
      footer={
        <>
          <CancelButton disabled={busy} />
          {/* Not disabled while it works: that would drop the keyboard focus from the page. */}
          <Button
            variant="danger"
            onClick={busy ? undefined : () => void confirm()}
            aria-busy={busy}
          >
            {busy ? (busyLabel ?? t.shell.deleting) : confirmLabel}
          </Button>
        </>
      }
    >
      <div id={bodyId} className="text-sm whitespace-pre-line text-ink-secondary wrap-anywhere">
        {body}
      </div>
      {error && (
        <p role="alert" className="mt-4 text-sm text-negative-ink">
          {error}
        </p>
      )}
    </Dialog>
  );
}
