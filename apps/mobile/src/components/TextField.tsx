import { forwardRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, font, radius, space, text, TOUCH } from '../theme/tokens';
import { AlertIcon, EyeIcon, EyeOffIcon } from './Icons';
import { Text } from './Text';
import { useMessages } from '../lib/language';

/**
 * A labelled field (rules §1.6: every input has a visible label). `password` adds the eye button
 * inside the right edge (§1.5 Password field): 44px, labelled, pressed state, never submits.
 * `aside` sits at the end of the label row (e.g. "Read from file" on an imported booking).
 */
export const TextField = forwardRef<
  ComponentRef<typeof TextInput>,
  TextInputProps & {
    label: string;
    error?: string | null;
    /** A quiet line under the field; an error takes its place. */
    hint?: string;
    /** Worth fixing, but it stops nothing: takes the hint's place. */
    warning?: string | null;
    password?: boolean;
    aside?: ReactNode;
  }
>(function TextField({ label, error, hint, warning, password, aside, style, ...props }, ref) {
  const t = useMessages();
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text variant="strong" nativeID={`${label}-label`}>
          {label}
        </Text>
        {aside}
      </View>
      <View>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          aria-labelledby={`${label}-label`}
          aria-invalid={!!error}
          placeholderTextColor={colors.inkMuted}
          secureTextEntry={password && !shown}
          selectionColor={colors.accent}
          {...props}
          style={[
            styles.input,
            password && styles.withButton,
            !!error && { borderColor: colors.negative },
            style,
          ]}
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? t.common.hidePassword : t.common.showPassword}
            accessibilityState={{ selected: shown }}
            onPress={() => setShown((s) => !s)}
            style={styles.toggle}
          >
            {shown ? (
              <EyeOffIcon size={18} color={colors.inkMuted} />
            ) : (
              <EyeIcon size={18} color={colors.inkMuted} />
            )}
          </Pressable>
        )}
      </View>
      {!!error && (
        <Text variant="meta" color={colors.negativeInk} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      {!error && !!warning && (
        <View style={styles.warning} accessibilityLiveRegion="polite">
          <AlertIcon size={16} color={colors.attentionInk} />
          <Text variant="meta" style={{ flex: 1 }}>
            {warning}
          </Text>
        </View>
      )}
      {!error && !warning && !!hint && (
        <Text variant="meta" color={colors.inkMuted}>
          {hint}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  // On a wash of its own, so it doesn't read as the red of an error, which stops Save.
  warning: {
    flexDirection: 'row',
    gap: space.s,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.s,
    borderRadius: radius.control,
    backgroundColor: colors.tintOrange,
  },
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 8,
  },
  input: {
    // grows with the phone's text size; a fixed height cuts the letters off
    minHeight: 48,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontFamily: font.regular,
    fontSize: text.body,
    color: colors.ink,
  },
  withButton: { paddingRight: 48 },
  toggle: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
