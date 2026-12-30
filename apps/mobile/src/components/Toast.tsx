import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { screenReaderChanged, undoTime } from '../lib/undoTime';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { Text } from './Text';

/** How far up a toast sits, over the tab bar; the room a page leaves so its end isn't covered. */
export const TOAST_BOTTOM = 112;

type Kind = 'info' | 'error';

/** One text button on a toast: Undo, View. */
export interface ToastAction {
  label: string;
  onPress: () => void;
}

/** How long a toast shows; one with an action stays as long as its Undo works (undoTime.ts). */
const SHOW_FOR = 4000;

/** Shows a toast; the returned function closes it early, once what it says is no longer true. */
type Show = (message: string, kind?: Kind | { kind?: Kind; action?: ToastAction }) => () => void;
const ToastContext = createContext<Show>(() => () => undefined);

/** The toast that shows, and the open sheets, the one on top last: they cover the rest of the app. */
const SpotContext = createContext<{
  toast: ReactNode;
  sheets: string[];
  setSheets: (change: (open: string[]) => string[]) => void;
}>({ toast: null, sheets: [], setSheets: () => undefined });

/** Where a sheet shows the toast while it's the one on top, as it would hide it otherwise. */
export function SheetToast() {
  const id = useId();
  const { toast, sheets, setSheets } = useContext(SpotContext);
  // layout: with an effect the toast would blink as a sheet closes
  useLayoutEffect(() => {
    setSheets((open) => [...open, id]);
    return () => setSheets((open) => open.filter((x) => x !== id));
  }, [id, setSheets]);
  return toast && sheets.at(-1) === id ? <View style={styles.inSheet}>{toast}</View> : null;
}

/** "Saved" and "Couldn't save" notes (rules §1.5 Toast), with at most one action. */
export const useToast = () => useContext(ToastContext);

/**
 * Toasts: bottom-centre, sign teal (errors negative-ink) with white text, gone after 4s (5s with an
 * action, 10s with a screen reader on); they sit above the tab bar. Announced to screen readers (polite for info, assertive for
 * errors). An action (Undo, View) is a bold white text button at the end, 44px tall; pressing it
 * closes the toast. Over an open sheet they have a row of their own above its buttons (SheetToast).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{
    message: string;
    kind: Kind;
    action?: ToastAction;
    id: number;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Undo lasts longer with a screen reader on (undoTime.ts): keep it told.
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then(
      (on) => live && screenReaderChanged(on),
      () => undefined,
    );
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', screenReaderChanged);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  const show = useCallback<Show>((message, how = 'info') => {
    const { kind = 'info', action } = typeof how === 'string' ? { kind: how } : how;
    clearTimeout(timer.current);
    const id = Date.now();
    setToast({ message, kind, action, id });
    timer.current = setTimeout(() => setToast(null), action ? undoTime() : SHOW_FOR);
    return () => setToast((now) => (now?.id === id ? null : now));
  }, []);
  const [sheets, setSheets] = useState<string[]>([]);
  const action = toast?.action;
  const box = toast && (
    <View
      key={toast.id}
      pointerEvents={action ? 'auto' : 'none'}
      accessibilityRole={toast.kind === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion={toast.kind === 'error' ? 'assertive' : 'polite'}
      style={[
        styles.toast,
        action && styles.withAction,
        { backgroundColor: toast.kind === 'error' ? colors.negativeInk : colors.sign },
      ]}
    >
      <Text
        variant="ui"
        color={colors.surface}
        style={action ? styles.messageWithAction : styles.message}
      >
        {toast.message}
      </Text>
      {action && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            clearTimeout(timer.current);
            setToast(null);
            action.onPress();
          }}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
        >
          <Text variant="ui" color={colors.surface} style={styles.actionLabel}>
            {action.label}
          </Text>
        </Pressable>
      )}
    </View>
  );
  return (
    <ToastContext.Provider value={show}>
      <SpotContext.Provider value={{ toast: box, sheets, setSheets }}>
        {children}
      </SpotContext.Provider>
      {box && sheets.length === 0 && (
        <View pointerEvents="box-none" style={styles.wrap}>
          {box}
        </View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  // clears the tab bar (56px + its bottom padding)
  wrap: {
    position: 'absolute',
    left: space.m,
    right: space.m,
    bottom: TOAST_BOTTOM,
    alignItems: 'center',
  },
  inSheet: { alignItems: 'center', paddingHorizontal: space.m, paddingVertical: space.s },
  toast: {
    borderRadius: radius.control,
    paddingHorizontal: space.m,
    paddingVertical: space.s + 4,
    maxWidth: 420,
  },
  // the action's 44px target sets the height
  withAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingVertical: 0,
    paddingRight: space.xs,
  },
  message: { textAlign: 'center' },
  messageWithAction: { flexShrink: 1, paddingVertical: space.s + 4 },
  action: {
    minHeight: TOUCH,
    minWidth: TOUCH,
    paddingHorizontal: space.s + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { fontFamily: font.bold, textDecorationLine: 'underline' },
});
