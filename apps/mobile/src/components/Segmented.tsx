import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  I18nManager,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { isLargeText } from '../lib/textScale';
import { useReduceMotion } from '../lib/useReduceMotion';
import { colors, font, motion, radius } from '../theme/tokens';
import { Text } from './Text';

type Box = { x: number; y: number; width: number; height: number };

const SLIDE_EASING = Easing.bezier(...motion.slide.easing);

/**
 * Segmented control (rules §1.5): muted track, 44px segments, the chosen one white and lifted.
 * The white highlight is one view that slides to the chosen segment (motion token `slide`), or
 * jumps there when the phone asks for reduced motion. `kind` "tabs" (a tab list) is for choosing a
 * view, "radio" (a radio group) for a choice in a form, as on the web.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  kind = 'tabs',
  disabled = false,
}: {
  label: string;
  /** null: nothing chosen yet. */
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** "tabs" for view filters, "radio" for form choices. */
  kind?: 'tabs' | 'radio';
  /** Shows the choice but can't change it (say why next to it). */
  disabled?: boolean;
}) {
  const reduceMotion = useReduceMotion();
  // Three choices don't fit a narrow phone, or large text, with the full padding.
  const { width, fontScale } = useWindowDimensions();
  const tight = width < 360 || isLargeText(fontScale);
  // Then labels of several words wrap, before "Everyone" breaks mid-word.
  const someWrap = options.some((o) => o.label.includes(' '));
  // With large text even their longest words don't fit side by side: one choice per row.
  const stacked =
    options.length > 2 && someWrap && (isLargeText(fontScale) || (width < 360 && fontScale > 1.1));
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const [anim] = useState(() => ({
    x: new Animated.Value(0),
    y: new Animated.Value(0),
    width: new Animated.Value(0),
  }));
  const shown = useRef<Box | null>(null);
  const target = value === null ? undefined : boxes[value];

  useEffect(() => {
    if (!target) return;
    const from = shown.current;
    shown.current = target;
    if (!from || reduceMotion.current) {
      anim.x.setValue(target.x);
      anim.y.setValue(target.y);
      anim.width.setValue(target.width);
      return;
    }
    const slide = (v: Animated.Value, toValue: number) =>
      Animated.timing(v, {
        toValue,
        duration: motion.slide.duration,
        easing: SLIDE_EASING,
        useNativeDriver: false,
      });
    const run = Animated.parallel([
      slide(anim.x, target.x),
      slide(anim.y, target.y),
      slide(anim.width, target.width),
    ]);
    run.start();
    return () => run.stop();
  }, [target, anim, reduceMotion]);

  return (
    <View
      accessibilityRole={kind === 'tabs' ? 'tablist' : 'radiogroup'}
      accessibilityLabel={label}
      style={[styles.track, stacked && styles.stacked]}
    >
      {target && (
        <Animated.View
          testID="segmented-highlight"
          pointerEvents="none"
          style={[
            styles.highlight,
            disabled && styles.flat,
            // onLayout's x and translateX count from the left in every language, so the highlight
            // starts from the left edge too: `end` when the layout runs right to left.
            I18nManager.isRTL ? { end: 0 } : { start: 0 },
            {
              top: anim.y,
              height: target.height,
              width: anim.width,
              transform: [{ translateX: anim.x }],
            },
          ]}
        />
      )}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole={kind === 'tabs' ? 'tab' : 'radio'}
            accessibilityState={
              kind === 'tabs' ? { selected: on, disabled } : { checked: on, disabled }
            }
            disabled={disabled}
            onPress={() => onChange(o.value)}
            onLayout={(e) => {
              const box = e.nativeEvent.layout;
              setBoxes((b) => {
                const was = b[o.value];
                const same =
                  was?.x === box.x &&
                  was.y === box.y &&
                  was.width === box.width &&
                  was.height === box.height;
                return same ? b : { ...b, [o.value]: box };
              });
            }}
            style={[
              styles.segment,
              tight && styles.tight,
              someWrap && !o.label.includes(' ') && styles.whole,
              on && !target && styles.on,
              on && !target && disabled && styles.flat,
            ]}
          >
            <Text
              variant="ui"
              color={on ? colors.ink : disabled ? colors.inkMuted : colors.inkSecondary}
              style={{ fontFamily: on ? font.bold : font.semibold }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.control,
    padding: 4,
    gap: 4,
  },
  stacked: { flexDirection: 'column', alignSelf: 'stretch' },
  segment: {
    flexShrink: 1,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radius.control - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tight: { paddingHorizontal: 6 },
  whole: { flexShrink: 0 },
  // the one shadow a segment may have (shadow-segment: 0 1px 2px ink/8%)
  on: {
    backgroundColor: colors.surface,
    boxShadow: '0 1px 2px rgba(16, 25, 27, 0.08)',
  },
  // a choice that can't be changed isn't lifted, so it doesn't look like something to press
  flat: {
    backgroundColor: colors.surfaceColumn,
    boxShadow: 'none',
    borderWidth: 1,
    borderColor: colors.borderInput,
  },
  highlight: {
    position: 'absolute',
    borderRadius: radius.control - 2,
    backgroundColor: colors.surface,
    boxShadow: '0 1px 2px rgba(16, 25, 27, 0.08)',
  },
});
