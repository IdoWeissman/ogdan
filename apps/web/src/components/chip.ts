/** A pill that is on or off: one choice of a few, or people to include. */
export const chipCls = (on: boolean) =>
  `min-h-11 rounded-full border px-3.5 text-[0.8125rem] font-semibold ${on ? 'border-sign bg-sign text-white' : 'border-border-input bg-surface text-ink hover:bg-surface-muted'}`;
