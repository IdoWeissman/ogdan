import { CopyIcon } from './Icons';

/** A code to show or read out (rules §2 · 08): monospaced on a plate, and pressing it copies it. */
export function CodePlate({
  code,
  label,
  onCopy,
  muted = false,
}: {
  code: string;
  /** What pressing it does, with the code. */
  label: string;
  onCopy: () => void;
  muted?: boolean;
}) {
  return (
    <button
      type="button"
      dir="ltr"
      onClick={onCopy}
      aria-label={label}
      className={`flex min-h-11 items-center gap-2 rounded-control border border-border bg-bg px-3 text-left font-mono text-[15px] font-extrabold tracking-[0.1em] hover:border-border-input ${muted ? 'text-ink-muted' : 'text-sign'}`}
    >
      <span className="min-w-0 wrap-anywhere">{code}</span>
      <CopyIcon size={16} className="shrink-0 text-ink-muted" />
    </button>
  );
}
