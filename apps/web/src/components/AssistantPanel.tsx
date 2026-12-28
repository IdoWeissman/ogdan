import { useApolloClient } from '@apollo/client/react';
import { createElement, useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import {
  ask,
  citedSources,
  confirmFailed,
  conversationOf,
  confirmSuggestion,
  describeSuggestion,
  fetchStatus,
  parseBlocks,
  parseInline,
  questionsResetAt,
  withAnswerEnded,
  withCard,
  withEvent,
  withQuestion,
  type AssistantStatus,
  type ChatMessage,
  type CitedSource,
  type Suggestion,
  type SuggestionCard as Card,
} from '../lib/assistant';
import { useMessages } from '../lib/language';
import { useHoldNotice } from '../lib/noticeHold';
import { useMediaQuery } from '../lib/useMediaQuery';
import { Button } from './Button';
import { CheckIcon, CloseIcon, SendIcon, SparkleIcon } from './Icons';
import { EmptyState, ErrorState, Skeleton } from './States';

interface Props {
  tripId: string;
  currency: string;
  canEdit: boolean;
  messages: ChatMessage[];
  setMessages: (update: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onClose: () => void;
}

/**
 * Trip assistant side panel — design rules §14. Non-modal on desktop (the trip stays usable
 * beside it), a full-screen sheet on phones.
 */
export function AssistantPanel({
  tripId,
  currency,
  canEdit,
  messages,
  setMessages,
  onClose,
}: Props) {
  const msg = useMessages().assistant.panel;
  const client = useApolloClient();
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = messages.some((m) => m.pending);

  // A refresh would lose the conversation, and where they don't both fit the message would cover
  // the panel's buttons.
  const roomBeside = useMediaQuery('(min-width: 1280px)');
  useHoldNotice(!roomBeside || !!input.trim() || messages.length > 0);

  const loadStatus = useCallback(() => {
    fetchStatus(tripId)
      .then((s) => {
        setStatus(s);
        setStatusError(false);
      })
      .catch(() => setStatusError(true));
  }, [tripId]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);
  useEffect(() => {
    inputRef.current?.focus();
  }, [status?.enabled]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);
  useEffect(
    () => () => {
      abort.current?.abort();
    },
    [],
  );

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const conversation = conversationOf(messages, currency);
    setInput('');
    setMessages((prev) => withQuestion(prev, q, msg.thinking));
    const { signal } = (abort.current = new AbortController());
    let failed: string | undefined;
    try {
      await ask(tripId, q, conversation, (e) => setMessages((prev) => withEvent(prev, e)), signal);
    } catch (err) {
      if (!signal.aborted) failed = (err as Error).message;
    }
    setMessages((prev) => withAnswerEnded(prev, failed));
    setStatus((s) => (s ? { ...s, remaining: Math.max(0, s.remaining - 1) } : s));
    inputRef.current?.focus();
  }

  async function confirm(msgIndex: number, card: Suggestion) {
    const patch = (p: Partial<Card>) => setMessages((prev) => withCard(prev, msgIndex, card.id, p));
    patch({ state: 'saving', error: undefined });
    try {
      await confirmSuggestion(tripId, card);
      patch({ state: 'saved' });
      // Our own change doesn't come back over the live subscription: refresh what's on screen.
      void client.refetchQueries({ include: 'active' });
    } catch (err) {
      patch(confirmFailed(err));
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  };

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="assistant-title"
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className="fixed inset-0 z-50 flex flex-col bg-surface lg:inset-y-0 lg:end-0 lg:start-auto lg:w-[420px] lg:border-s lg:border-border lg:shadow-popover"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="flex items-center gap-2">
          <SparkleIcon className="text-accent" />
          <h2 id="assistant-title" className="text-[17px] font-bold">
            {msg.title}
          </h2>
        </div>
        <button
          type="button"
          aria-label={msg.close}
          onClick={onClose}
          className="flex size-11 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-muted"
        >
          <CloseIcon />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4" aria-live="polite" aria-busy={busy}>
        {!status && !statusError && <Skeleton className="h-28" />}
        {statusError && (
          <ErrorState
            message={msg.unreachable}
            onRetry={() => {
              setStatusError(false);
              loadStatus();
            }}
          />
        )}
        {status && !status.enabled && <EmptyState title={msg.off} body={msg.offBody} />}
        {status?.enabled && messages.length === 0 && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-secondary">{msg.intro}</p>
            <div className="flex flex-wrap gap-2">
              {msg.starters.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  disabled={status.remaining === 0}
                  className="min-h-11 rounded-full border border-border-input bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-60"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <ol className="flex flex-col gap-5">
          {messages.map((m, i) =>
            m.role === 'user' ? (
              <li
                key={i}
                className="max-w-[85%] self-end rounded-card bg-accent-tint px-4 py-2.5 text-[15px] whitespace-pre-wrap text-accent-deep"
              >
                <span className="sr-only">{msg.you}</span>
                {m.text}
              </li>
            ) : (
              <li key={i} className="flex flex-col gap-3">
                <span className="sr-only">{msg.assistant}</span>
                {m.text && <Answer text={m.text} sources={citedSources(m)} tripId={tripId} />}
                {m.status && (
                  <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
                    <span
                      aria-hidden="true"
                      className="size-2 animate-pulse rounded-full bg-accent"
                    />
                    {m.status}
                  </p>
                )}
                {m.suggestions?.map((s) => (
                  <SuggestionCard
                    key={s.id}
                    card={s}
                    currency={currency}
                    canEdit={canEdit}
                    onConfirm={() => void confirm(i, s)}
                    onDismiss={() =>
                      setMessages((prev) => withCard(prev, i, s.id, { state: 'dismissed' }))
                    }
                    onRestore={() =>
                      setMessages((prev) => withCard(prev, i, s.id, { state: undefined }))
                    }
                  />
                ))}
                {!canEdit && !!m.suggestions?.length && (
                  <p className="text-[13px] text-ink-muted">{msg.viewerCant}</p>
                )}
                {!m.pending && citedSources(m).length > 0 && (
                  <SourceList sources={citedSources(m)} tripId={tripId} />
                )}
                {m.error && (
                  <p role="alert" className="text-sm text-negative-ink">
                    {m.error}
                  </p>
                )}
              </li>
            ),
          )}
        </ol>
        <div ref={endRef} />
      </div>

      {status?.enabled && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex flex-col gap-2 border-t border-border px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]"
        >
          <div className="flex items-end gap-2">
            <label htmlFor="assistant-input" className="sr-only">
              {msg.ask}
            </label>
            <textarea
              id="assistant-input"
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={2000}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={msg.askPlaceholder}
              disabled={status.remaining === 0}
              className="max-h-32 min-h-11 flex-1 resize-none rounded-control border border-border-input bg-surface px-3 py-2.5 text-[15px] [field-sizing:content] placeholder:text-ink-muted"
            />
            <Button
              type="submit"
              aria-label={msg.send}
              className="px-3"
              disabled={busy || !input.trim() || status.remaining === 0}
            >
              <SendIcon />
            </Button>
          </div>
          <p className="text-xs text-ink-muted">
            {status.remaining === 0
              ? msg.usedUp(questionsResetAt())
              : msg.left(status.remaining, status.limit)}
          </p>
        </form>
      )}
    </section>
  );
}

function Answer({
  text,
  sources,
  tripId,
}: {
  text: string;
  sources: CitedSource[];
  tripId: string;
}) {
  const msg = useMessages().assistant.panel;
  const byId = new Map(sources.map((s) => [s.id, s]));
  const inline = (t: string) =>
    parseInline(t).map((part, i) => {
      if (part.kind === 'bold') return <strong key={i}>{part.text}</strong>;
      if (part.kind === 'text') return <span key={i}>{part.text}</span>;
      const src = byId.get(part.id);
      if (!src) return null;
      return (
        <Link
          key={i}
          to={`/trips/${tripId}/${src.path}`}
          title={src.title}
          aria-label={msg.sourceA11y(src.title)}
          className="mx-0.5 inline-flex min-h-6 min-w-6 items-center justify-center rounded-chip bg-surface-muted px-1.5 align-baseline text-xs font-semibold text-accent-strong no-underline hover:bg-accent-tint"
        >
          {src.number}
        </Link>
      );
    });
  return (
    <div className="flex flex-col gap-2 text-[15px] leading-relaxed text-ink">
      {parseBlocks(text).map((b, i) =>
        b.kind === 'p' ? (
          <p key={i} className="whitespace-pre-wrap">
            {inline(b.text)}
          </p>
        ) : (
          createElement(
            b.kind,
            {
              key: i,
              start: b.kind === 'ol' ? b.start : undefined,
              className: `flex flex-col gap-1 ps-5 ${b.kind === 'ol' ? 'list-decimal' : 'list-disc'}`,
            },
            b.items.map((item, j) => <li key={j}>{inline(item)}</li>),
          )
        ),
      )}
    </div>
  );
}

function SourceList({ sources, tripId }: { sources: CitedSource[]; tripId: string }) {
  const msg = useMessages().assistant.panel;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-semibold text-ink-muted">{msg.sources}</p>
      <ul className="flex flex-wrap gap-2">
        {sources.map((s) => (
          <li key={s.id}>
            <Link
              to={`/trips/${tripId}/${s.path}`}
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-control border border-border px-3 text-[13px] text-ink-secondary no-underline hover:bg-surface-muted"
            >
              <span className="font-semibold text-accent-strong">{s.number}</span>
              <span className="truncate">{s.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SuggestionCard({
  card,
  currency,
  canEdit,
  onConfirm,
  onDismiss,
  onRestore,
}: {
  card: Card;
  currency: string;
  canEdit: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  onRestore: () => void;
}) {
  const msg = useMessages().assistant.panel;
  if (card.state === 'dismissed' && !card.unsure) return null;
  const { title, lines } = describeSuggestion(card, currency);
  if (card.state === 'replaced' || card.state === 'dismissed')
    return (
      <p className="flex flex-wrap items-center gap-x-4 text-sm text-ink-muted">
        {card.state === 'replaced'
          ? `${msg.replaced} · ${lines[0]}`
          : `${msg.dismissed} · ${lines[0]}. ${msg.mayBeAdded}`}
        <button
          type="button"
          aria-label={msg.undoA11y(lines[0]!)}
          onClick={onRestore}
          className="min-h-11 min-w-11 text-start font-semibold text-accent-strong underline"
        >
          {msg.undo}
        </button>
      </p>
    );
  return (
    <div className="flex flex-col gap-3 rounded-card border border-accent-tint-border bg-accent-tint p-4">
      <div className="flex flex-col gap-1">
        <p className="text-[13px] font-semibold text-accent-strong">{title}</p>
        <p className="text-[15px] font-semibold text-accent-deep">{lines[0]}</p>
        {lines.slice(1).map((line, i) => (
          <p key={i} className="text-[13px] break-words text-accent-ink-soft">
            {line}
          </p>
        ))}
      </div>
      {card.state === 'saved' ? (
        <p
          role="status"
          className="flex items-center gap-1.5 text-sm font-semibold text-accent-strong"
        >
          <CheckIcon size={16} /> {msg.added}
        </p>
      ) : canEdit ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={onConfirm} disabled={card.state === 'saving'}>
            {card.state === 'saving' ? msg.adding : msg.confirm}
          </Button>
          <Button variant="secondary" onClick={onDismiss}>
            {msg.dismiss}
          </Button>
        </div>
      ) : null}
      {card.error && (
        <p role="alert" className="text-sm text-negative-ink">
          {card.error}
        </p>
      )}
    </div>
  );
}
