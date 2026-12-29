import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  addMonths,
  localToday,
  longDate,
  monthGrid,
  monthNames,
  monthOf,
  monthTitle,
  yearPage,
} from '../lib/calendar';
import { colors, font, lineHeight, radius, space, TOUCH } from '../theme/tokens';
import { CalendarIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from './Icons';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { useMessages } from '../lib/language';
import { intlLocale } from '../../../web/src/lib/i18n/locale';

/** Sunday first: 2023-01-01 was a Sunday. "S M T…" or "א׳ ב׳ ג׳…", and the full names for screen readers. */
const weekdays = (style: 'narrow' | 'long') =>
  Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(intlLocale(), { weekday: style, timeZone: 'UTC' }).format(
      new Date(Date.UTC(2023, 0, 1 + i)),
    ),
  );

/**
 * The phone's date field (rules §1.5 Date field): a labelled 48px trigger, "Fri, Nov 20, 2026"
 * with a calendar icon, that opens a month calendar in a sheet. 44px day cells, the chosen day
 * filled `sign`, today bold and underlined, days before `min` disabled; Today in the footer.
 * The month's name opens the years, then the months: any date is five taps away.
 * Plain React Native, no native date picker. `error` gives it the error look with the message.
 */
export function DateField({
  label,
  value,
  onChange,
  min,
  error,
  placeholder,
  aside,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  error?: string | null;
  placeholder?: string;
  /** At the end of the label row, like TextField's. */
  aside?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const sh = useMessages().shell;
  const shown = value ? longDate(value) : (placeholder ?? sh.chooseDate);
  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text variant="strong">{label}</Text>
        {aside}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sh.changeField(label, value ? shown : sh.notSetInline)}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.field,
          !!error && styles.invalid,
          pressed && { borderColor: colors.accent },
        ]}
      >
        <Text numberOfLines={1} color={value ? colors.ink : colors.inkMuted} style={{ flex: 1 }}>
          {shown}
        </Text>
        <CalendarIcon size={18} color={colors.inkSecondary} />
      </Pressable>
      {error && (
        <Text variant="meta" color={colors.negativeInk}>
          {error}
        </Text>
      )}
      {open && (
        <CalendarSheet
          title={label}
          value={value}
          min={min}
          onPick={(d) => {
            onChange(d);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </View>
  );
}

function CalendarSheet({
  title,
  value,
  min,
  onPick,
  onClose,
}: {
  title: string;
  value: string;
  min?: string;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const today = localToday();
  const sh = useMessages().shell;
  // Opens on the chosen day's month, else the earliest allowed one, else this month.
  const [shown, setShown] = useState(() => monthOf(value || (min && min > today ? min : today)));
  const [choosing, setChoosing] = useState<'day' | 'year' | 'month'>('day');
  const earliest = min ? monthOf(min) : null;
  const index = (at: { year: number; month: number }) => at.year * 12 + at.month;
  const years = yearPage(shown.year);
  /** What the arrows step by, and their names. */
  const [step, back, forward] = {
    day: [1, sh.previousMonth, sh.nextMonth] as const,
    month: [12, sh.previousYear, sh.nextYear] as const,
    year: [12 * 12, sh.earlierYears, sh.laterYears] as const,
  }[choosing];
  // The last month an arrow back could still reach.
  const before = {
    day: index(shown) - 1,
    month: shown.year * 12 - 1,
    year: years[0]! * 12 - 1,
  }[choosing];
  const atEarliest = !!earliest && before < index(earliest);
  /** Never before the earliest month allowed. */
  const show = (at: { year: number; month: number }) =>
    setShown(earliest && index(at) < index(earliest) ? earliest : at);
  const todayAllowed = !min || today >= min;

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <Pressable
          accessibilityRole="button"
          disabled={!todayAllowed}
          onPress={() => onPick(today)}
          style={styles.todayBtn}
        >
          <Text variant="strong" color={todayAllowed ? colors.accentStrong : colors.inkMuted}>
            {sh.today}
          </Text>
        </Pressable>
      }
    >
      <View style={styles.monthRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={back}
          disabled={atEarliest}
          onPress={() => show(addMonths(shown, -step))}
          style={styles.navBtn}
        >
          <ChevronLeftIcon size={20} color={atEarliest ? colors.border : colors.ink} />
        </Pressable>
        {choosing === 'year' ? (
          <Text variant="strong" accessibilityRole="header" accessibilityLiveRegion="polite">
            {`${years[0]}–${years[11]}`}
          </Text>
        ) : (
          <Pressable
            testID="choose-month"
            accessibilityRole="button"
            accessibilityLabel={sh.chooseMonth(
              choosing === 'day' ? monthTitle(shown.year, shown.month) : String(shown.year),
            )}
            onPress={() => setChoosing('year')}
            style={styles.titleBtn}
          >
            <Text variant="strong" accessibilityLiveRegion="polite">
              {choosing === 'day' ? monthTitle(shown.year, shown.month) : shown.year}
            </Text>
            <ChevronDownIcon size={16} color={colors.inkSecondary} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={forward}
          onPress={() => show(addMonths(shown, step))}
          style={styles.navBtn}
        >
          <ChevronRightIcon size={20} color={colors.ink} />
        </Pressable>
      </View>
      {choosing === 'year' && (
        <Choices
          options={years.map((year) => ({
            label: String(year),
            on: year === shown.year,
            disabled: !!earliest && year < earliest.year,
            onPress: () => {
              show({ year, month: shown.month });
              setChoosing('month');
            },
          }))}
        />
      )}
      {choosing === 'month' && (
        <Choices
          options={monthNames().map((label, month) => ({
            label,
            name: monthTitle(shown.year, month),
            on: month === shown.month,
            disabled: !!earliest && index({ year: shown.year, month }) < index(earliest),
            onPress: () => {
              setShown({ year: shown.year, month });
              setChoosing('day');
            },
          }))}
        />
      )}
      {choosing === 'day' && (
        <View style={styles.month}>
          <View
            style={styles.week}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {weekdays('narrow').map((d, i) => (
              <Text key={i} variant="meta" color={colors.inkMuted} style={styles.weekday}>
                {d}
              </Text>
            ))}
          </View>
          {monthGrid(shown.year, shown.month).map((week, w) => (
            <View key={w} style={styles.week}>
              {week.map((day, i) => {
                if (!day) return <View key={i} style={styles.cell} />;
                const disabled = !!min && day < min;
                const selected = day === value;
                const isToday = day === today;
                return (
                  <Pressable
                    key={day}
                    accessibilityRole="button"
                    accessibilityLabel={isToday ? sh.dayToday(longDate(day)) : longDate(day)}
                    accessibilityState={{ selected, disabled }}
                    disabled={disabled}
                    onPress={() => onPick(day)}
                    style={({ pressed }) => [
                      styles.cell,
                      selected && styles.selected,
                      pressed && !selected && { backgroundColor: colors.surfaceMuted },
                    ]}
                  >
                    <Text
                      color={selected ? colors.surface : disabled ? colors.inkMuted : colors.ink}
                      style={[
                        isToday && { fontFamily: font.bold, textDecorationLine: 'underline' },
                        disabled && { opacity: 0.5 },
                      ]}
                    >
                      {Number(day.slice(8))}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </Sheet>
  );
}

/** Twelve years or months, three to a row. */
function Choices({
  options,
}: {
  options: {
    label: string;
    /** For screen readers, when the label alone says too little. */
    name?: string;
    on: boolean;
    disabled: boolean;
    onPress: () => void;
  }[];
}) {
  return (
    <View style={[styles.month, styles.choices]}>
      {options.map((o) => (
        <Pressable
          key={o.label}
          accessibilityRole="button"
          accessibilityLabel={o.name ?? o.label}
          accessibilityState={{ selected: o.on, disabled: o.disabled }}
          disabled={o.disabled}
          onPress={o.onPress}
          style={({ pressed }) => [
            styles.choice,
            o.on && styles.selected,
            pressed && !o.on && { backgroundColor: colors.surfaceMuted },
          ]}
        >
          <Text
            variant="strong"
            color={o.on ? colors.surface : o.disabled ? colors.inkMuted : colors.ink}
            style={o.disabled && { opacity: 0.5 }}
          >
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The weekday letters' row: a meta line with 4px above and below. */
const WEEKDAYS = lineHeight.meta + 2 * space.xs;

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.s,
  },
  wrap: { gap: 6 },
  field: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingLeft: 14,
    paddingRight: 12,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.negative },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  // As tall as six weeks, so the month arrows stay put from month to month.
  month: { gap: space.xs, minHeight: 6 * TOUCH + 6 * space.xs + WEEKDAYS },
  titleBtn: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.s,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 0, alignContent: 'space-around' },
  choice: {
    width: '33.33%',
    minHeight: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: space.xs },
  cell: {
    flex: 1,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  selected: { backgroundColor: colors.sign },
  todayBtn: { minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
