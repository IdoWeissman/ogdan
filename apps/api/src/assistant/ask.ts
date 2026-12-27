import type { ApolloServer } from '@apollo/server';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import type { Context } from '../graphql/context.js';
import { graphqlAs } from '../graphql/run.js';
import { localDate } from '../lib/time.js';
import { defineTools } from '../mcp/tools.js';
import type { Storage } from '../storage.js';
import { runAssistant, type AssistantOptions } from './agent.js';
import type { Embedder } from './embeddings.js';
import { searchTrip, syncTrip } from './search.js';

export interface AskServices {
  env: Env;
  db: Db;
  storage: Storage;
  apollo: ApolloServer<Context>;
  embedder: Embedder | null;
  fetch?: typeof fetch;
}

/** The trip member who asks. */
export interface Asker {
  tripId: string;
  userId: string;
  role: string;
  user: { name: string };
  trip: { name: string; timeZone: string; startDate: Date; endDate: Date };
}

/**
 * Answers one question about a trip: brings the search index up to date, then runs the agent loop
 * with the member's own tools. The Ask panel's route and the answer eval both go through here, so
 * the eval measures the prompt, tools, search and model the app really uses.
 */
export async function askAssistant(
  services: AskServices,
  asker: Asker,
  ask: Pick<AssistantOptions, 'question' | 'history' | 'emit' | 'signal'> & {
    /** The trip's local date, "YYYY-MM-DD"; the eval pins it so answers don't depend on the day. */
    today?: string;
  },
): Promise<{ inputTokens: number; outputTokens: number }> {
  const { env, db, storage, apollo, embedder } = services;
  const { tripId, userId, trip } = asker;
  await syncTrip(db, tripId, embedder);
  const gql = graphqlAs({ apollo, db, env, storage, viewerId: userId, auth: 'session' });
  return runAssistant({
    apiKey: env.ANTHROPIC_API_KEY!,
    model: env.ASSISTANT_MODEL ?? env.ANTHROPIC_MODEL,
    fetch: services.fetch,
    trip: {
      id: tripId,
      name: trip.name,
      timeZone: trip.timeZone,
      today: ask.today ?? localDate(new Date(), trip.timeZone),
      startDate: trip.startDate.toISOString().slice(0, 10),
      endDate: trip.endDate.toISOString().slice(0, 10),
      viewerName: asker.user.name,
      role: asker.role,
    },
    tools: defineTools(gql, userId),
    search: (q) => searchTrip(db, tripId, q, embedder),
    history: ask.history,
    question: ask.question,
    emit: ask.emit,
    signal: ask.signal,
  });
}
