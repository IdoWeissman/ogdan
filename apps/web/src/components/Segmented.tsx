import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { optionForKey } from '../lib/rovingKeys';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Box {
  left: number;
  width: number;
  top: number;
  height: number;
}

interface SegmentedProps<T extends string> {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** "tabs" for view filters, "radio" for form choices. */
  kind?: 'tabs' | 'radio';
  /** Shows the choice but can't change it (say why next to it). */
  disabled?: boolean;
  className?: string;
}

/**
 * Muted track, selected segment white with a subtle shadow — design rules §1.5. One tab stop:
 * the selected segment; arrow keys (and Home / End) move the choice, as tabs and radio groups do.
 * The white highlight is one element that slides to the chosen segment (motion token `slide`).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  kind = 'tabs',
  disabled = false,
  className = '',
}: SegmentedProps<T>) {
  const isTabs = kind === 'tabs';
  const track = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const selectedIndex = options.findIndex((o) => o.value === value);
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      // With large text the segments don't fit side by side: they stack. Measured side by side.
      el.style.flexDirection = 'row';
      // By the segments, not scrollWidth: the highlight may still be on its way from a wider place.
      const boxes = [...el.querySelectorAll('button')].map((b) => [
        b.offsetLeft,
        b.offsetLeft + b.offsetWidth,
      ]);
      const taken = Math.max(...boxes.flat()) - Math.min(...boxes.flat());
      const { paddingLeft, paddingRight } = getComputedStyle(el);
      const room =
        el.clientWidth - (parseFloat(paddingLeft) || 0) - (parseFloat(paddingRight) || 0);
      const overflows = el.clientWidth > 0 && taken > room + 1;
      el.style.flexDirection = overflows ? 'column' : '';
      const button = el.querySelectorAll<HTMLButtonElement>('button')[selectedIndex];
      const next =
        button && button.offsetWidth
          ? {
              left: button.offsetLeft,
              width: button.offsetWidth,
              top: button.offsetTop,
              height: button.offsetHeight,
            }
          : null;
      setBox((b) =>
        b?.left === next?.left &&
        b?.width === next?.width &&
        b?.top === next?.top &&
        b?.height === next?.height
          ? b
          : next,
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.querySelectorAll('button').forEach((b) => observer.observe(b));
    return () => observer.disconnect();
  }, [selectedIndex, options.length]);
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const rtl = track.current ? getComputedStyle(track.current).direction === 'rtl' : false;
    const next = optionForKey(e, index, options.length, rtl);
    if (next === null) return;
    e.preventDefault();
    onChange(options[next]!.value);
    track.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };
  // a choice that can't be changed isn't lifted, so it doesn't look like something to press
  const chosen = disabled
    ? 'border border-border-input bg-surface-column'
    : 'bg-surface shadow-segment';
  return (
    <div
      ref={track}
      role={isTabs ? 'tablist' : 'radiogroup'}
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={`relative isolate flex gap-1 rounded-card bg-surface-muted p-1 ${className}`}
    >
      {box && (
        <div
          data-testid="segmented-highlight"
          aria-hidden="true"
          className={`absolute left-0 -z-10 rounded-control ${chosen} motion-safe:transition-[transform,width,top] motion-safe:duration-(--duration-slide) motion-safe:ease-slide`}
          style={{
            width: `${box.width}px`,
            transform: `translateX(${box.left}px)`,
            top: `${box.top}px`,
            height: `${box.height}px`,
          }}
        />
      )}
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={isTabs ? 'tab' : 'radio'}
            aria-selected={isTabs ? selected : undefined}
            aria-checked={isTabs ? undefined : selected}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onKeyDown={(e) => onKeyDown(e, i)}
            onClick={() => onChange(o.value)}
            className={`min-h-11 flex-1 rounded-control px-3.5 text-sm max-[359px]:px-1.5 whitespace-nowrap disabled:cursor-not-allowed ${
              selected
                ? `font-semibold text-ink ${box ? '' : chosen}`
                : `font-medium ${disabled ? 'text-ink-muted' : 'text-ink-secondary'}`
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
