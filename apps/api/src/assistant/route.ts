import { randomUUID } from 'node:crypto';
import type { ApolloServer } from '@apollo/server';
import express, { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { sessionFromRequest } from '../auth/session.js';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import type { Context } from '../graphql/context.js';
import { graphqlAs } from '../graphql/run.js';
import { defineTools, ToolError } from '../mcp/tools.js';
import type { Storage } from '../storage.js';
import { CUT_SHORT, SUGGEST_TOOLS, type AssistantEvent } from './agent.js';
import { askAssistant } from './ask.js';
import { confirmOnce } from './confirmOnce.js';
import { withCards } from './cards.js';
import { demoClaude } from './demo.js';
import { assistantEnabled, countTokens, questionsLeft, takeAi } from './usage.js';
import { voyageEmbedder, type Embedder } from './embeddings.js';
import { translateError } from '../i18n/errors.js';
import { localeFromHeader } from '../i18n/locale.js';

const Ask = z.object({
  question: z.string().trim().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(8000) }))
    .max(20)
    .default([]),
  /** Suggestion cards of the conversation and what the user did with them. */
  cards: z
    .array(
      z.object({
        what: z.string().max(300),
        state: z.enum(['added', 'dismissed', 'waiting', 'unsure']),
      }),
    )
    .max(20)
    .default([]),
});

/** The latest of a conversation, as each question sends all of it again. */
const MAX_HISTORY = 40_000;
function recent(history: z.infer<typeof Ask>['history']) {
  let room = MAX_HISTORY;
  const from = history.findLastIndex((turn) => (room -= turn.content.length) < 0);
  const kept = history.slice(from + 1);
  // a conversation starts with the person
  return kept.slice(
    Math.max(
      0,
      kept.findIndex((turn) => turn.role === 'user'),
    ),
  );
}

const Confirm = z.object({
  tool: z.enum(Object.values(SUGGEST_TOOLS) as [string, ...string[]]),
  args: z.record(z.string(), z.unknown()),
  key: z.uuid().optional(),
});

/**
 * The in-app trip assistant (cookie session, trip members only):
 *   GET  /api/trips/:tripId/assistant          → { enabled, semantic, remaining, limit }
 *   POST /api/trips/:tripId/assistant/ask      → Server-Sent Events (see AssistantEvent)
 *   POST /api/trips/:tripId/assistant/confirm  → runs a write the user confirmed on a card
 */
export function assistantRouter(opts: {
  env: Env;
  db: Db;
  storage: Storage;
  apollo: ApolloServer<Context>;
  fetch?: typeof fetch;
}): Router {
  const { env, db, storage, apollo } = opts;
  const router = Router();
  const demo = env.ASSISTANT_DRIVER === 'demo';
  const enabled = assistantEnabled(env);
  const embedder: Embedder | null = env.VOYAGE_API_KEY
    ? voyageEmbedder({ apiKey: env.VOYAGE_API_KEY, model: env.VOYAGE_MODEL, fetch: opts.fetch })
    : null;

  /** Signed-in trip member, or an error response. */
  async function member(req: Request, res: Response) {
    const userId = await sessionFromRequest(req, env.JWT_SECRET, db);
    if (!userId) {
      res.status(401).json({ error: 'You must be signed in.' });
      return null;
    }
    const tripId = String(req.params.tripId);
    const m = z.uuid().safeParse(tripId).success
      ? await db.tripMember.findUnique({
          where: { tripId_userId: { tripId, userId } },
          include: { user: { select: { name: true } }, trip: true },
        })
      : null;
    if (!m) {
      res.status(404).json({ error: 'Trip not found.' });
      return null;
    }
    return m;
  }

  router.get('/api/trips/:tripId/assistant', async (req, res) => {
    const m = await member(req, res);
    if (!m) return;
    res.json({
      enabled,
      semantic: embedder !== null,
      remaining: enabled ? await questionsLeft(db, env, m.userId) : 0,
      limit: env.ASSISTANT_DAILY_QUESTIONS,
    });
  });

  router.post(
    '/api/trips/:tripId/assistant/ask',
    rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }),
    express.json({ limit: '256kb' }),
    async (req, res) => {
      const m = await member(req, res);
      if (!m) return;
      if (!enabled) {
        res.status(503).json({ error: 'The assistant is not set up on this server.' });
        return;
      }
      const parsed = Ask.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Ask a question (up to 2,000 characters).' });
        return;
      }
      if (!(await takeAi(db, env, m.userId, 'questions'))) {
        res.status(429).json({ error: 'You’ve reached today’s assistant limit.' });
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      const locale = localeFromHeader(req.headers['accept-language']);
      const emit = (event: AssistantEvent) => {
        // Statuses and errors in the page's language (the answer follows the question's).
        if (event.type === 'status') event = { ...event, text: translateError(event.text, locale) };
        if (event.type === 'text' && event.text.endsWith(CUT_SHORT))
          event = { ...event, text: `\n\n${translateError(CUT_SHORT, locale)}` };
        if (event.type === 'error')
          event = { ...event, message: translateError(event.message, locale) };
        if (event.type === 'suggestion') event = { ...event, key: randomUUID() };
        if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
      };

      const disconnected = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) disconnected.abort();
      });

      try {
        emit({ type: 'status', text: 'Reading the trip…' });
        const usage = await askAssistant(
          { env, db, storage, apollo, embedder, fetch: demo ? demoClaude : opts.fetch },
          m,
          {
            question: withCards(parsed.data.question, parsed.data.cards),
            history: recent(parsed.data.history),
            emit,
            signal: disconnected.signal,
          },
        );
        await countTokens(db, m.userId, usage);
        emit({ type: 'done', ...usage });
      } catch (err) {
        if (disconnected.signal.aborted) return;
        console.error('Assistant failed', err);
        emit({ type: 'error', message: 'The assistant ran into a problem. Please try again.' });
      }
      res.end();
    },
  );

  router.post('/api/trips/:tripId/assistant/confirm', express.json(), async (req, res) => {
    const m = await member(req, res);
    if (!m) return;
    const parsed = Confirm.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Unknown action.' });
      return;
    }
    // The same tool the MCP server exposes, run as this user: roles and validation apply.
    const gql = graphqlAs({ apollo, db, env, storage, viewerId: m.userId, auth: 'session' });
    const tool = defineTools(gql, m.userId).find((t) => t.name === parsed.data.tool)!;
    const args = z.object(tool.inputSchema).safeParse({ ...parsed.data.args, tripId: m.tripId });
    if (!args.success) {
      res.status(400).json({ error: args.error.issues[0]?.message ?? 'Invalid details.' });
      return;
    }
    try {
      const run = () => tool.run(args.data as Record<string, unknown>);
      const { key } = parsed.data;
      const outcome = key ? await confirmOnce(db, m.userId, key, run) : { result: await run() };
      if (outcome === 'unknown') {
        res.status(409).json({
          error: "We can't tell if this was added. Check the trip before you add it again.",
        });
        return;
      }
      res.json(outcome);
    } catch (err) {
      if (err instanceof ToolError) {
        res.status(400).json({ error: err.message });
        return;
      }
      throw err;
    }
  });

  return router;
}
