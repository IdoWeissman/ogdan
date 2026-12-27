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
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  assistant,
  citedSources,
  confirmFailed,
  conversationOf,
  describeSuggestion,
  failedQuestion,
  parseBlocks,
  parseInline,
  questionsResetAt,
  sectionOf,
  withAnswerEnded,
  withAnswerStopped,
  withCard,
  withEvent,
  withoutFailed,
  withQuestion,
  type AssistantStatus,
  type ChatMessage,
  type CitedSource,
  type SuggestionCard,
} from '../lib/assistant';
import { useMessages } from '../lib/language';
import { isLargeText, MAX_FONT_SCALE } from '../lib/textScale';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, text, TOUCH } from '../theme/tokens';
import { Button } from './Button';
import { CheckIcon, CloseIcon, SendIcon, SparkleIcon, StopIcon } from './Icons';
import { useKeyboardUp } from './Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from './States';
import { Text } from './Text';

/** This close to the end of the conversation, a growing answer keeps the end in view. */
const NEAR_END = 80;
/** Long enough for Android to put a new layout on screen, in ms. */
const SETTLE_MS = 150;

/**
 * The trip assistant on the phone (rules M1–M4 · App trip assistant), the web's Ask panel as a
 * full screen over the trip. It stays mounted while closed, so the conversation and a half-typed
 * question are kept and an answer being written carries on; `onAnswered` says when it arrives.
 */
export function TripAssistant({
  open,
  onClose,
  onAnswered,
}: {
  open: boolean;
  onClose: () => void;
  /** An answer arrived, or failed, while the assistant was closed. */
  onAnswered?: (failed: boolean) => void;
}) {
  const { trip } = useTrip();
  const t = useMessages().assistant.panel;
  const client = useApolloClient();
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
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

  async function send(question: string, earlier = messages) {
    if (answering.current) return;
    const { signal } = (answering.current = new AbortController());
    setMessages(withQuestion(earlier, question, t.thinking));
    let answer = '';
    const cards: string[] = [];
    let failed: string | undefined;
    let errored = false;
    try {
      await assistant.ask(
        trip.id,
        question,
        conversationOf(earlier, trip.currency),
        (e) => {
          if (signal.aborted) return;
          if (e.type === 'text') answer += e.text;
          if (e.type === 'error') errored = true;
          if (e.type === 'suggestion') {
            const { title, lines } = describeSuggestion(e, trip.currency);
            cards.push([title, ...lines].join('. '));
          }
          setMessages((prev) => withEvent(prev, e));
        },
        signal,
      );
    } catch (err) {
      failed = (err as Error).message;
      errored = true;
    }
    if (signal.aborted) return; // stopped, or left the trip
    answering.current = null;
    setMessages((prev) => withAnswerEnded(prev, failed));
    if (!onScreen.current) {
      onAnswered?.(errored);
      AccessibilityInfo.announceForAccessibility(errored ? t.noAnswer : t.newAnswer);
    } else if (!errored && (answer || cards.length))
      AccessibilityInfo.announceForAccessibility(
        [answer.replace(/\*\*|\s?\[S\d+\]/g, ''), ...cards].filter(Boolean).join('\n'),
      );
    void loadStatus();
  }

  function stop() {
    answering.current?.abort();
    answering.current = null;
    setMessages(withAnswerStopped);
    AccessibilityInfo.announceForAccessibility(t.stopped);
    void loadStatus();
  }

  function retry() {
    const question = failedQuestion(messages);
    if (question !== undefined) void send(question, withoutFailed(messages));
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
      patch(confirmFailed(err));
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
      draft={draft}
      onDraft={setDraft}
      onSend={(q) => void send(q)}
      onStop={stop}
      onRetry={retry}
      onConfirm={(i, card) => void confirm(i, card)}
      onDismiss={(i, card, dismissed) =>
        setMessages((prev) =>
          withCard(prev, i, card.id, { state: dismissed ? 'dismissed' : undefined }),
        )
      }
      onOpen={(path) => {
        onClose();
        // `withAnchor` puts the section's list under a booking, so back returns to it.
        router.navigate(`/trips/${trip.id}/${path}` as Href, { withAnchor: true });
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
  draft,
  onDraft,
  onSend,
  onStop,
  onRetry,
  onConfirm,
  onDismiss,
  onOpen,
  onClose,
}: {
  status: AssistantStatus | null;
  statusFailed: boolean;
  onRetryStatus: () => void;
  messages: ChatMessage[];
  draft: string;
  onDraft: (text: string) => void;
  onSend: (question: string) => void;
  onStop: () => void;
  /** Asks the question again whose answer failed. */
  onRetry: () => void;
  onConfirm: (messageIndex: number, card: SuggestionCard) => void;
  /** Dismisses a card, or with `false` brings it back. */
  onDismiss: (messageIndex: number, card: SuggestionCard, dismissed: boolean) => void;
  /** Closes the assistant and opens a page of the trip, relative to it. */
  onOpen: (path: string) => void;
  onClose: () => void;
}) {
  const all = useMessages();
  const t = all.assistant.panel;
  const { canEdit } = useTrip();
  const insets = useSafeAreaInsets();
  const keyboardUp = useKeyboardUp();
  const large = isLargeText(useWindowDimensions().fontScale);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  /**
   * What a growing conversation keeps in view: its end, but never past the top of the last
   * question, so a long answer is read from its start; just the end, once the person scrolls there;
   * or nothing, while they read further up.
   */
  const following = useRef<'question' | 'end' | null>('question');
  const heights = useRef({ view: 0, content: 0 });
  /** Where the last question starts and how tall it is; unknown until a new one is laid out. */
  const question = useRef({ y: Infinity, height: 0 });
  const settled = useRef<ReturnType<typeof setTimeout>>(undefined);
  const busy = messages.some((m) => m.pending);
  const usedUp = status?.remaining === 0;
  const canRetry = failedQuestion(messages) !== undefined && !usedUp;
  const canSend = !busy && !usedUp && draft.trim().length > 0;

  const follow = () => {
    if (!following.current) return;
    // A question that fills the screen scrolls on, to leave half of it for the answer.
    const { y, height } = question.current;
    const top = y - space.m + Math.max(0, height - heights.current.view / 2);
    if (following.current === 'question' && heights.current.content - heights.current.view > top)
      scroll.current?.scrollTo({ y: top, animated: false });
    else scroll.current?.scrollToEnd({ animated: false });
  };
  const keepUp = () => {
    if (messages.length === 0) return;
    follow();
    // Android can run a scroll before the layout that asked for it, which left the sources, the
    // last thing to appear, below the fold. So scroll once more when the layout is on screen.
    clearTimeout(settled.current);
    settled.current = setTimeout(follow, SETTLE_MS);
  };
  useEffect(() => () => clearTimeout(settled.current), []);
  const noteEnd = ({ nativeEvent: n }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const below = n.contentSize.height - n.layoutMeasurement.height - n.contentOffset.y;
    following.current = below < NEAR_END ? 'end' : null;
  };
  const send = (asked: string) => {
    Keyboard.dismiss(); // room to read the answer
    following.current = 'question';
    question.current = { y: Infinity, height: 0 };
    onDraft('');
    onSend(asked.trim());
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
          testID="assistant-conversation"
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          // Only the person's own scrolling stops following the answer. A plain onScroll also
          // reports our scroll to the end, by then outdated by an answer that kept growing.
          onScrollBeginDrag={() => {
            following.current = null;
          }}
          onScrollEndDrag={noteEnd}
          onMomentumScrollEnd={noteEnd}
          onContentSizeChange={(_, height) => {
            heights.current.content = height;
            keepUp();
          }}
          onLayout={({ nativeEvent }) => {
            heights.current.view = nativeEvent.layout.height;
            keepUp();
          }}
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
          {messages.map((m, i) => {
            const sources = citedSources(m);
            return m.role === 'user' ? (
              <View
                key={i}
                testID="assistant-question"
                style={styles.question}
                onLayout={({ nativeEvent }) => {
                  if (i < messages.length - 2) return;
                  question.current = nativeEvent.layout;
                  keepUp();
                }}
              >
                <Text color={colors.accentDeep} accessibilityLabel={`${t.you}${m.text}`} selectable>
                  {m.text}
                </Text>
              </View>
            ) : (
              <View key={i} style={styles.answer}>
                {m.text.trim() ? <Answer text={m.text} sources={sources} /> : null}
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
                    // Acting on a card changes its height: stay beside it, also for someone who
                    // got there with a screen reader, whose scrolling isn't a drag.
                    onConfirm={() => {
                      following.current = null;
                      onConfirm(i, card);
                    }}
                    onDismiss={(dismissed) => {
                      following.current = null;
                      onDismiss(i, card, dismissed);
                    }}
                    onSee={() => onOpen(sectionOf[card.tool])}
                  />
                ))}
                {!canEdit && !!m.suggestions?.length && (
                  <Text variant="meta" color={colors.inkMuted}>
                    {t.viewerCant}
                  </Text>
                )}
                {!m.pending && sources.length > 0 && (
                  <View style={{ gap: space.s }}>
                    <Text variant="label" color={colors.inkMuted}>
                      {t.sources}
                    </Text>
                    <View style={styles.wrap}>
                      {sources.map((s) => (
                        <Pressable
                          key={s.id}
                          accessibilityRole="link"
                          accessibilityLabel={t.sourceA11y(s.title)}
                          onPress={() => onOpen(s.path)}
                          style={({ pressed }) => [styles.source, pressed && styles.pressed]}
                        >
                          <Text variant="meta" color={colors.accentStrong} style={styles.number}>
                            {s.number}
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
                    {canRetry && i === messages.length - 1 ? m.error : t.unfinished}
                  </Text>
                ) : null}
                {m.stopped ? (
                  <Text variant="ui" color={colors.inkMuted}>
                    {t.stopped}
                  </Text>
                ) : null}
                {canRetry && i === messages.length - 1 ? (
                  <Button
                    testID="assistant-retry"
                    variant="secondary"
                    label={m.stopped ? t.askAgain : all.common.tryAgain}
                    style={styles.start}
                    onPress={() => {
                      following.current = 'question';
                      onRetry();
                    }}
                  />
                ) : null}
              </View>
            );
          })}
          {/* Large text: said here instead of beside the count, to leave the answer more room. */}
          {status?.enabled && large && !busy && (
            <Text variant="meta" color={colors.inkMuted}>
              {t.canBeWrong}
            </Text>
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
                value={draft}
                onChangeText={onDraft}
                placeholder={t.askPlaceholder}
                placeholderTextColor={colors.inkMuted}
                selectionColor={colors.accent}
                editable={!usedUp}
                style={styles.input}
              />
              {busy ? (
                <Pressable
                  testID="assistant-stop"
                  accessibilityRole="button"
                  accessibilityLabel={t.stop}
                  onPress={onStop}
                  style={({ pressed }) => [
                    styles.send,
                    pressed && { backgroundColor: colors.signRaised },
                  ]}
                >
                  <StopIcon color={colors.surface} />
                </Pressable>
              ) : (
                <Pressable
                  testID="assistant-send"
                  accessibilityRole="button"
                  accessibilityLabel={t.send}
                  accessibilityState={{ disabled: !canSend }}
                  disabled={!canSend}
                  onPress={() => send(draft)}
                  style={({ pressed }) => [
                    styles.send,
                    pressed && { backgroundColor: colors.signRaised },
                    !canSend && { backgroundColor: colors.accentTintBorder },
                  ]}
                >
                  <SendIcon color={canSend ? colors.surface : colors.accentDeep} />
                </Pressable>
              )}
            </View>
            <Text variant="meta" color={colors.inkMuted}>
              {usedUp
                ? t.usedUp(questionsResetAt())
                : (large ? t.leftShort : t.left)(status.remaining, status.limit)}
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
function Answer({ text: answer, sources }: { text: string; sources: CitedSource[] }) {
  const numbers = new Map(sources.map((s) => [s.id, s.number]));
  const inline = (line: string) =>
    parseInline(line).map((part, i) => {
      if (part.kind === 'text') return part.text;
      if (part.kind === 'bold')
        return (
          <Text key={i} variant="strong">
            {part.text}
          </Text>
        );
      const number = numbers.get(part.id);
      if (!number) return null;
      return (
        <Text key={i} variant="meta" color={colors.accentStrong} style={styles.cite}>
          {/* an isolate: in Hebrew the number stays after an English name instead of joining it */}
          {`\u2068\u00a0${number}\u00a0\u2069`}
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
                <Text>{block.kind === 'ol' ? `${block.start + j}.` : '•'}</Text>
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
  onSee,
}: {
  card: SuggestionCard;
  onConfirm: () => void;
  onDismiss: (dismissed: boolean) => void;
  /** Opens the section it was added to. */
  onSee: () => void;
}) {
  const { trip, canEdit } = useTrip();
  const t = useMessages().assistant.panel;
  const { title, lines } = describeSuggestion(card, trip.currency);
  const what = lines[0]!;
  if (card.state === 'dismissed' || card.state === 'replaced')
    return (
      <View style={styles.dismissed}>
        <Text variant="ui" color={colors.inkMuted} style={{ flexShrink: 1 }}>
          {`${card.state === 'replaced' ? t.replaced : t.dismissed} · ${what}`}
        </Text>
        <LinkButton label={t.undo} a11y={t.undoA11y(what)} onPress={() => onDismiss(false)} />
        {card.unsure ? (
          <View style={styles.unsure}>
            <Text variant="ui" color={colors.inkMuted}>
              {t.mayBeAdded}
            </Text>
            <LinkButton label={t.see[card.tool]} onPress={onSee} />
          </View>
        ) : null}
      </View>
    );
  return (
    <View style={styles.card}>
      <View style={{ gap: space.xs }}>
        <Text variant="meta" color={colors.accentStrong} style={styles.number}>
          {title}
        </Text>
        <Text variant="strong" color={colors.accentDeep}>
          {what}
        </Text>
        {lines.slice(1).map((line, i) => (
          <Text key={i} variant="meta" color={colors.accentInkSoft}>
            {line}
          </Text>
        ))}
      </View>
      {card.state === 'saved' ? (
        <View style={styles.saved} accessibilityLiveRegion="polite">
          <View style={styles.status}>
            <CheckIcon size={16} color={colors.accentStrong} />
            <Text variant="strong" color={colors.accentStrong}>
              {t.added}
            </Text>
          </View>
          <LinkButton label={t.see[card.tool]} onPress={onSee} />
        </View>
      ) : canEdit ? (
        <View style={styles.wrap}>
          <Button
            testID="assistant-confirm"
            label={card.state === 'saving' ? t.adding : t.confirm}
            accessibilityLabel={card.state === 'saving' ? undefined : t.confirmA11y(what)}
            busy={card.state === 'saving'}
            onPress={onConfirm}
          />
          <Button
            variant="secondary"
            label={t.dismiss}
            accessibilityLabel={t.dismissA11y(what)}
            disabled={card.state === 'saving'}
            onPress={() => onDismiss(true)}
          />
        </View>
      ) : null}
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

/** A text button, 44px tall. */
function LinkButton({
  label,
  a11y,
  onPress,
}: {
  label: string;
  a11y?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}
    >
      <Text variant="strong" color={colors.accentStrong} style={styles.underlined}>
        {label}
      </Text>
    </Pressable>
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
  saved: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m },
  dismissed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m },
  unsure: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.m,
  },
  link: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center' },
  underlined: { textDecorationLine: 'underline' },
  start: { alignSelf: 'flex-start' },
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
