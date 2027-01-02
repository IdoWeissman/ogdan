/**
 * On what leads to a plan's backups, for the focus when the button that asked for them is gone. An
 * activity opens over the day plan, so the last one is on top.
 */
export const backupsFocus = (planId: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-backups-of]')]
    .filter((el) => el.dataset.backupsOf === planId)
    .at(-1);
