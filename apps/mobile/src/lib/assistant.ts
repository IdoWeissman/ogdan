import { fetch } from 'expo/fetch';
import { assistantClient } from '../../../web/src/lib/assistant';
import { API_URL } from './config';
import { logRequestError } from './errors';
import { loadToken } from './session';

/**
 * The trip assistant's API client for the phone: the web's, with the session token instead of its
 * cookie. Expo's fetch, because React Native's own doesn't stream an answer as it is written.
 */
export const assistant = assistantClient({
  baseUrl: API_URL,
  fetch: async (url, init) => {
    const token = await loadToken();
    try {
      return await fetch(url, {
        ...init,
        credentials: 'omit',
        headers: { ...init.headers, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      });
    } catch (err) {
      if (!init.signal?.aborted) logRequestError(`Assistant ${url}`, err);
      throw err;
    }
  },
});

/** Answers, sources and suggestion cards, the same as the web's panel. */
export {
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
} from '../../../web/src/lib/assistant';
