/**
 * Which option a key moves to in a tab list or a radio group, which are one tab stop: the arrows go
 * around, Home and End to the ends. Null for any other key. Right to left (Hebrew), the next option
 * is the one on the left.
 */
export function optionForKey(
  key: string,
  index: number,
  count: number,
  rtl: boolean,
): number | null {
  const last = count - 1;
  if (key === (rtl ? 'ArrowLeft' : 'ArrowRight') || key === 'ArrowDown')
    return index === last ? 0 : index + 1;
  if (key === (rtl ? 'ArrowRight' : 'ArrowLeft') || key === 'ArrowUp')
    return index === 0 ? last : index - 1;
  if (key === 'Home') return 0;
  return key === 'End' ? last : null;
}
