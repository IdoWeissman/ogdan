import { useApolloClient } from '@apollo/client/react';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  assistant,
  describeSuggestion,
  historyOf,
  parseBlocks,
  parseInline,
  withAnswerEnded,
  withCard,
  withEvent,
  withQuestion,
  type AssistantStatus,
  type ChatMessage,
  type Source,
  type SuggestionCard,
} from '../lib/assistant';
import { useMessages } from '../lib/language';
import { MAX_FONT_SCALE } from '../lib/textScale';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, text, TOUCH } from '../theme/tokens';
import { Button } from './Button';
import { CheckIcon, CloseIcon, SendIcon, SparkleIcon } from './Icons';
import { useKeyboardUp } from './Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from './States';
import { Text } from './Text';

/** This close to the end of the conversation, a growing answer keeps the end in view. */
const NEAR_END = 80;

/**
 * The trip assistant on the phone (rules M1–M4 · App trip assistant), the web's Ask panel as a
 * full screen over the trip. It stays mounted while closed, so the conversation is kept and an
 * answer being written carries on.
 */
export function TripAssistant({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { trip } = useTrip();
  const t = useMessages().assistant.panel;
  const client = useApolloClient();
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const onScreen = useRef(open);
  useEffect(() => {
    onScreen.current = open;
  }, [open]);
  const answering = useRef<AbortController | null>(null);
  useEffect(() => () => answering.current?.abort(), []);

  const loadStatus = useCallback(
    () =>
      assistant.fetchStatus(trip.id).then(
        (s) => {
          setStatus(s);
          setStatusFailed(false);
        },
        () => setStatusFailed(true),
      ),
    [trip.id],
  );
  useEffect(() => {
    if (open) void loadStatus();
  }, [open, loadStatus]);

  async function send(question: string) {
    if (answering.current) return;
    const { signal } = (answering.current = new AbortController());
    setMessages((prev) => withQuestion(prev, question, t.thinking));
    let answer = '';
    let failed: string | undefined;
    try {
      await assistant.ask(
        trip.id,
        question,
        historyOf(messages),
        (e) => {
          if (e.type === 'text') answer += e.text;
          if (e.type === 'error') answer = '';
          setMessages((prev) => withEvent(prev, e));
        },
        signal,
      );
    } catch (err) {
      failed = (err as Error).message;
    }
    if (signal.aborted) return; // left the trip
    answering.current = null;
    setMessages((prev) => withAnswerEnded(prev, failed));
    if (answer && !failed && onScreen.current)
      AccessibilityInfo.announceForAccessibility(answer.replace(/\*\*|\s?\[S\d+\]/g, ''));
    void loadStatus();
  }

  async function confirm(messageIndex: number, card: SuggestionCard) {
    const patch = (p: Partial<SuggestionCard>) =>
      setMessages((prev) => withCard(prev, messageIndex, card.id, p));
    patch({ state: 'saving', error: undefined });
    try {
      await assistant.confirmSuggestion(trip.id, card);
      patch({ state: 'saved' });
      // Our own change doesn't come back over the live subscription: refresh what's on screen.
      void client.refetchQueries({ include: 'active' }).catch(() => undefined);
    } catch (err) {
      patch({ state: undefined, error: (err as Error).message });
    }
  }

  if (!open) return null;
  return (
    <AssistantScreen
      status={status}
      statusFailed={statusFailed}
      onRetryStatus={() => {
        setStatusFailed(false);
        void loadStatus();
      }}
      messages={messages}
      onSend={(q) => void send(q)}
      onConfirm={(i, card) => void confirm(i, card)}
      onDismiss={(i, card) =>
        setMessages((prev) => withCard(prev, i, card.id, { state: 'dismissed' }))
      }
      onOpenSource={(source) => {
        onClose();
        // `withAnchor` puts the section's list under a booking, so back returns to it.
        router.navigate(`/trips/${trip.id}/${source.path}` as Href, { withAnchor: true });
      }}
      onClose={onClose}
    />
  );
}

function AssistantScreen({
  status,
  statusFailed,
  onRetryStatus,
  messages,
  onSend,
  onConfirm,
  onDismiss,
  onOpenSource,
  onClose,
}: {
  status: AssistantStatus | null;
  statusFailed: boolean;
  onRetryStatus: () => void;
  messages: ChatMessage[];
  onSend: (question: string) => void;
  onConfirm: (messageIndex: number, card: SuggestionCard) => void;
  onDismiss: (messageIndex: number, card: SuggestionCard) => void;
  onOpenSource: (source: Source) => void;
  onClose: () => void;
}) {
  const all = useMessages();
  const t = all.assistant.panel;
  const insets = useSafeAreaInsets();
  const keyboardUp = useKeyboardUp();
  const [input, setInput] = useState('');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const atEnd = useRef(true);
  const busy = messages.some((m) => m.pending);
  const usedUp = status?.remaining === 0;
  const canSend = !busy && !usedUp && input.trim().length > 0;

  const toEnd = () => {
    if (atEnd.current && messages.length > 0) scroll.current?.scrollToEnd({ animated: false });
  };
  const noteEnd = ({ nativeEvent: n }: NativeSyntheticEvent<NativeScrollEvent>) => {
    atEnd.current =
      n.contentSize.height - n.layoutMeasurement.height - n.contentOffset.y < NEAR_END;
  };
  const send = (question: string) => {
    Keyboard.dismiss(); // room to read the answer
    atEnd.current = true;
    setInput('');
    onSend(question.trim());
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView testID="trip-assistant" behavior="padding" style={styles.screen}>
        {/* The phone's clock and icons are white: they need the sign colour behind them. */}
        <View style={{ height: insets.top, backgroundColor: colors.sign }} />
        <View style={styles.head}>
          <SparkleIcon color={colors.accent} />
          <Text variant="title" accessibilityRole="header" style={styles.fill}>
            {t.title}
          </Text>
          <Pressable
            testID="close-assistant"
            accessibilityRole="button"
            accessibilityLabel={t.close}
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <CloseIcon size={20} color={colors.inkSecondary} />
          </Pressable>
        </View>

        <ScrollView
          ref={scroll}
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          // Only the person's own scrolling stops following the answer. A plain onScroll also
          // reports our scroll to the end, by then outdated by an answer that kept growing.
          onScrollBeginDrag={() => {
            atEnd.current = false;
          }}
          onScrollEndDrag={noteEnd}
          onMomentumScrollEnd={noteEnd}
          // A growing answer, and the keyboard opening, keep the end in view.
          onContentSizeChange={toEnd}
          onLayout={toEnd}
        >
          {!status && !statusFailed && <Skeleton style={{ height: 112 }} />}
          {!status && statusFailed && (
            <ErrorBlock message={t.unreachable} onRetry={onRetryStatus} />
          )}
          {status && !status.enabled && <EmptyBlock message={t.offApp} />}
          {status?.enabled && messages.length === 0 && (
            <>
              <Text color={colors.inkSecondary}>{t.intro}</Text>
              <View style={styles.wrap}>
                {t.starters.map((s) => (
                  <Pressable
                    key={s}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: usedUp }}
                    disabled={usedUp}
                    onPress={() => send(s)}
                    style={({ pressed }) => [
                      styles.starter,
                      pressed && styles.pressed,
                      usedUp && { opacity: 0.6 },
                    ]}
                  >
                    <Text variant="ui">{s}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          {messages.map((m, i) =>
            m.role === 'user' ? (
              <View key={i} style={styles.question}>
                <Text color={colors.accentDeep} accessibilityLabel={`${t.you}${m.text}`} selectable>
                  {m.text}
                </Text>
              </View>
            ) : (
              <View key={i} style={styles.answer}>
                {m.text.trim() ? <Answer text={m.text} sources={m.sources ?? []} /> : null}
                {m.status ? (
                  <View style={styles.status} accessibilityLiveRegion="polite">
                    <Skeleton tone={colors.accent} style={styles.dot} />
                    <Text variant="ui" color={colors.inkMuted}>
                      {m.status}
                    </Text>
                  </View>
                ) : null}
                {m.suggestions?.map((card) => (
                  <SuggestionCardView
                    key={card.id}
                    card={card}
                    onConfirm={() => onConfirm(i, card)}
                    onDismiss={() => onDismiss(i, card)}
                  />
                ))}
                {!m.pending && !!m.sources?.length && (
                  <View style={{ gap: space.s }}>
                    <Text variant="label" color={colors.inkMuted}>
                      {t.sources}
                    </Text>
                    <View style={styles.wrap}>
                      {m.sources.map((s) => (
                        <Pressable
                          key={s.id}
                          accessibilityRole="link"
                          accessibilityLabel={t.sourceA11y(s.title)}
                          onPress={() => onOpenSource(s)}
                          style={({ pressed }) => [styles.source, pressed && styles.pressed]}
                        >
                          <Text variant="meta" color={colors.accentStrong} style={styles.number}>
                            {s.id.slice(1)}
                          </Text>
                          <Text
                            variant="meta"
                            color={colors.inkSecondary}
                            numberOfLines={1}
                            style={{ flexShrink: 1 }}
                          >
                            {s.title}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
                {m.error ? (
                  <Text
                    color={colors.negativeInk}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="assertive"
                  >
                    {m.error}
                  </Text>
                ) : null}
              </View>
            ),
          )}
        </ScrollView>

        {status?.enabled && (
          <View
            style={[
              styles.composer,
              { paddingBottom: (keyboardUp ? 0 : insets.bottom) + space.m - 4 },
            ]}
          >
            <View style={styles.row}>
              <TextInput
                testID="assistant-input"
                accessibilityLabel={t.ask}
                multiline
                maxLength={2000}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                value={input}
                onChangeText={setInput}
                placeholder={t.askPlaceholder}
                placeholderTextColor={colors.inkMuted}
                selectionColor={colors.accent}
                editable={!usedUp}
                style={styles.input}
              />
              <Pressable
                testID="assistant-send"
                accessibilityRole="button"
                accessibilityLabel={t.send}
                accessibilityState={{ disabled: !canSend, busy }}
                disabled={!canSend}
                onPress={() => send(input)}
                style={({ pressed }) => [
                  styles.send,
                  pressed && { backgroundColor: colors.signRaised },
                  !canSend && { backgroundColor: colors.accentTintBorder },
                ]}
              >
                <SendIcon color={canSend ? colors.surface : colors.accentDeep} />
              </Pressable>
            </View>
            <Text variant="meta" color={colors.inkMuted}>
              {usedUp ? t.usedUp : t.left(status.remaining, status.limit)}
            </Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * Paragraphs, bullets, bold, and citations as small numbers. The numbers match the Sources row
 * under the answer, which has the touch targets.
 */
function Answer({ text: answer, sources }: { text: string; sources: Source[] }) {
  const known = new Set(sources.map((s) => s.id));
  const inline = (line: string) =>
    parseInline(line).map((part, i) => {
      if (part.kind === 'text') return part.text;
      if (part.kind === 'bold')
        return (
          <Text key={i} variant="strong">
            {part.text}
          </Text>
        );
      if (!known.has(part.id)) return null;
      return (
        <Text key={i} variant="meta" color={colors.accentStrong} style={styles.cite}>
          {`\u00a0${part.id.slice(1)}\u00a0`}
        </Text>
      );
    });
  return (
    <View style={{ gap: space.s }}>
      {parseBlocks(answer).map((block, i) =>
        block.kind === 'p' ? (
          <Text key={i} selectable>
            {inline(block.text)}
          </Text>
        ) : (
          <View key={i} style={{ gap: space.xs }}>
            {block.items.map((item, j) => (
              <View key={j} style={styles.bullet}>
                <Text aria-hidden>•</Text>
                <Text selectable style={styles.fill}>
                  {inline(item)}
                </Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

/** What the assistant suggests adding. Nothing is saved until Confirm. */
function SuggestionCardView({
  card,
  onConfirm,
  onDismiss,
}: {
  card: SuggestionCard;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  const { trip, canEdit } = useTrip();
  const t = useMessages().assistant.panel;
  if (card.state === 'dismissed') return null;
  const { title, lines } = describeSuggestion(card, trip.currency);
  return (
    <View style={styles.card}>
      <View style={{ gap: space.xs }}>
        <Text variant="meta" color={colors.accentStrong} style={styles.number}>
          {title}
        </Text>
        <Text variant="strong" color={colors.accentDeep}>
          {lines[0]}
        </Text>
        {lines[1] ? (
          <Text variant="meta" color={colors.accentInkSoft}>
            {lines[1]}
          </Text>
        ) : null}
      </View>
      {card.state === 'saved' ? (
        <View style={styles.saved} accessibilityLiveRegion="polite">
          <CheckIcon size={16} color={colors.accentStrong} />
          <Text variant="strong" color={colors.accentStrong}>
            {t.added}
          </Text>
        </View>
      ) : canEdit ? (
        <View style={styles.wrap}>
          <Button
            testID="assistant-confirm"
            label={card.state === 'saving' ? t.adding : t.confirm}
            busy={card.state === 'saving'}
            onPress={onConfirm}
          />
          <Button
            variant="secondary"
            label={t.dismiss}
            disabled={card.state === 'saving'}
            onPress={onDismiss}
          />
        </View>
      ) : (
        <Text variant="meta" color={colors.accentInkSoft}>
          {t.viewerCant}
        </Text>
      )}
      {card.error ? (
        <Text
          color={colors.negativeInk}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
        >
          {card.error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  fill: { flex: 1 },
  pressed: { backgroundColor: colors.surfaceMuted },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingStart: space.m,
    paddingEnd: space.xs,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  close: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  content: { padding: space.m, gap: space.m },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  starter: {
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.m,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: TOUCH / 2,
    backgroundColor: colors.surface,
  },
  question: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radius.card,
    backgroundColor: colors.accentTint,
  },
  answer: { gap: space.m - 4 },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  dot: { width: 8, height: 8, borderRadius: 4 },
  bullet: { flexDirection: 'row', gap: space.s, paddingStart: space.xs },
  cite: { fontFamily: font.bold, backgroundColor: colors.surfaceMuted },
  number: { fontFamily: font.bold },
  source: {
    minHeight: TOUCH,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m - 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  card: {
    gap: space.m - 4,
    padding: space.m,
    borderWidth: 1,
    borderColor: colors.accentTintBorder,
    borderRadius: radius.card,
    backgroundColor: colors.accentTint,
  },
  saved: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  composer: {
    gap: space.s,
    paddingHorizontal: space.m,
    paddingTop: space.m - 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 128,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    fontFamily: font.regular,
    fontSize: text.body,
    color: colors.ink,
  },
  send: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.sign,
  },
});
