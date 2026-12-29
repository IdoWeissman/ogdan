import * as Popover from '@radix-ui/react-popover';
import { useId, useState } from 'react';
import {
  DayPicker,
  type ChevronProps,
  type DropdownProps,
  type MonthGridProps,
} from 'react-day-picker';
import { enUS, he } from 'react-day-picker/locale';
import { intlLocale, isRtl } from '../lib/i18n/locale';
import { useLocale } from '../lib/language';
import { CalendarIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from './Icons';
import { usePortalContainer } from './PortalContainer';
import { Select } from './Select';
import { useMessages } from '../lib/language';

/** "2027-05-14" ↔ local Date (no time-zone drift: dates are calendar days). */
const parse = (iso: string | undefined) => {
  if (!iso) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : undefined;
};
const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const label = (d: Date) =>
  new Intl.DateTimeFormat(intlLocale(), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);

function NavChevron({ orientation, className }: ChevronProps) {
  const Icon =
    orientation === 'left'
      ? ChevronLeftIcon
      : orientation === 'down'
        ? ChevronDownIcon
        : ChevronRightIcon;
  return <Icon size={18} className={className} />;
}

/** The month and the year above the days, so a passport's year isn't dozens of taps away. */
function CaptionSelect({ options = [], value, onChange, ...aria }: DropdownProps) {
  return (
    <Select
      size="sm"
      // On the narrowest phones the name needs the arrow's room.
      className="min-w-0 px-2 font-bold max-[359px]:[&>span:last-child]:hidden max-[18rem]:[&>span:last-child]:hidden"
      aria-label={aria['aria-label']}
      options={options.map((o) => ({
        value: String(o.value),
        label: o.label,
        disabled: o.disabled,
      }))}
      value={String(value)}
      // The chosen one in the middle: an expiry date is years ahead, and they would be out of view.
      openAt={String(value)}
      onValueChange={(v) =>
        // DayPicker only reads the value.
        onChange?.({ target: { value: v } } as React.ChangeEvent<HTMLSelectElement>)
      }
    />
  );
}

/** The focused day was focused before the calendar got its height, so it may have ended up out of view. */
function keepFocusInView(box: HTMLDivElement | null) {
  if (!box || typeof ResizeObserver === 'undefined') return;
  const seen = new ResizeObserver(() => {
    if (box.contains(document.activeElement))
      document.activeElement?.scrollIntoView({ block: 'nearest' });
  });
  seen.observe(box);
  return () => seen.disconnect();
}

/** The days scroll when the screen is too short; the month, the year and the footer never leave it.
 * No scroll bar: it would take a day's width, and the row it cuts says there is more. */
function ScrollingGrid(props: MonthGridProps) {
  return (
    <div
      ref={keepFocusInView}
      className="min-h-0 scroll-pt-11 overflow-y-auto [scrollbar-width:none]"
    >
      <table {...props} />
    </div>
  );
}

/** A day's width: 44px, less where seven of them don't fit (a 320px phone; 26px of padding and border). */
const DAY = 'h-11 w-[min(--spacing(11),(var(--radix-popover-content-available-width)-26px)/7)]';

/** The years offered: old enough for when a passport was issued, far enough for a licence's end. */
const YEARS_BACK = 20;
const YEARS_AHEAD = 50;

export interface DateFieldProps {
  /** ISO date "YYYY-MM-DD" or "". */
  value: string;
  onChange: (iso: string) => void;
  /** Earliest selectable ISO date. */
  min?: string;
  id?: string;
  placeholder?: string;
  /** Its name, when no `<label>` gives it one. */
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/** Date picker: field-styled trigger + calendar popover (react-day-picker). Design rules §1.5 · Date field. */
export function DateField({ value, onChange, min, id, placeholder, ...aria }: DateFieldProps) {
  const valueId = useId();
  const t = useMessages();
  const rtl = isRtl(useLocale());
  const [open, setOpen] = useState(false);
  const container = usePortalContainer();
  const selected = parse(value);
  const minDate = parse(min);
  const thisYear = new Date().getFullYear();
  const shownYear = selected?.getFullYear() ?? thisYear;
  const firstMonth = minDate ?? new Date(Math.min(thisYear - YEARS_BACK, shownYear), 0);
  const lastMonth = new Date(Math.max(thisYear + YEARS_AHEAD, shownYear), 11);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        id={id}
        {...aria}
        // Its label names it, which would leave the date itself unsaid.
        aria-describedby={[valueId, aria['aria-describedby']].filter(Boolean).join(' ')}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-control border bg-surface pe-3 ps-3 py-1 text-start text-sm transition-colors hover:border-ink-muted aria-[invalid=true]:border-negative data-[state=open]:border-accent ${
          selected ? 'text-ink' : 'text-ink-muted'
        } border-border-input`}
      >
        <span id={valueId} className="min-w-0">
          {selected ? label(selected) : (placeholder ?? t.shell.selectDate)}
        </span>
        <CalendarIcon size={16} className="shrink-0 text-ink-muted" />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          // On a phone with large text only the text grows: sizes that grow too leave no room for days.
          className="z-[60] flex max-[18rem]:[--spacing:4px] max-h-(--radix-popover-content-available-height) max-w-(--radix-popover-content-available-width) flex-col rounded-card border border-border bg-surface p-3 text-ink shadow-popover"
          // let DayPicker focus the selected day (or today) instead of the first button
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DayPicker
            mode="single"
            locale={rtl ? he : enUS}
            dir={rtl ? 'rtl' : 'ltr'}
            autoFocus
            required={false}
            selected={selected}
            defaultMonth={selected ?? minDate}
            captionLayout="dropdown"
            // A date set before `min` still opens on its own month.
            startMonth={selected && selected < firstMonth ? selected : firstMonth}
            endMonth={lastMonth}
            disabled={minDate ? { before: minDate } : undefined}
            onSelect={(d) => {
              if (d) onChange(toIso(d));
              setOpen(false);
            }}
            weekStartsOn={0}
            labels={{
              // The Hebrew ones it brings address a man (rules §1.9).
              labelPrevious: () => t.shell.previousMonth,
              labelNext: () => t.shell.nextMonth,
              labelMonthDropdown: () => t.shell.month,
              labelYearDropdown: () => t.shell.year,
            }}
            components={{ Chevron: NavChevron, Dropdown: CaptionSelect, MonthGrid: ScrollingGrid }}
            classNames={{
              root: 'relative flex min-h-0 flex-col',
              months: 'flex min-h-0 min-w-0',
              month: 'flex min-h-0 min-w-0 flex-col gap-2',
              month_caption: 'flex h-11 shrink-0 items-center pe-23',
              dropdowns: 'flex min-w-0 gap-1 [&>:last-child]:shrink-0',
              nav: 'absolute top-0 end-0 flex gap-1',
              button_previous:
                'flex size-11 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-muted disabled:opacity-40',
              button_next:
                'flex size-11 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-muted disabled:opacity-40',
              chevron: '',
              month_grid: 'border-collapse',
              weekdays: '',
              weekday: 'sticky top-0 z-10 h-11 bg-surface text-xs font-semibold text-ink-muted',
              week: '',
              day: `${DAY} p-0 text-center`,
              day_button:
                'h-11 w-full rounded-control text-sm figures hover:bg-surface-muted focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:hover:bg-transparent',
              selected:
                '[&>button]:bg-sign [&>button]:font-semibold [&>button]:text-white [&>button]:hover:bg-sign-raised',
              today:
                '[&>button]:font-bold [&>button]:underline [&>button]:decoration-2 [&>button]:underline-offset-4',
              disabled: '[&>button]:text-border-input',
              outside: '[&>button]:text-ink-muted',
            }}
          />
          <div className="mt-1 flex shrink-0 justify-between border-t border-surface-muted px-1 pt-2">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="min-h-11 rounded-control px-3 text-sm font-semibold text-ink-secondary hover:bg-surface-muted"
            >
              {t.shell.clear}
            </button>
            <button
              type="button"
              disabled={!!minDate && toIso(new Date()) < (min ?? '')}
              onClick={() => {
                onChange(toIso(new Date()));
                setOpen(false);
              }}
              className="min-h-11 rounded-control px-3 text-sm font-semibold text-accent hover:bg-accent-tint disabled:opacity-40"
            >
              {t.shell.today}
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
