import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { ToldError } from '../../../web/src/lib/documents';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { API_URL } from './config';

/**
 * Error codes whose server message is written for people (wrong password, email taken, no account
 * for a reset, too many reset emails, a spent reset link, …).
 */
const USER_CODES = new Set([
  'BAD_USER_INPUT',
  'ACCOUNT_EXISTS',
  'ACCOUNT_NOT_FOUND',
  'RATE_LIMITED',
  'EMAIL_UNAVAILABLE',
  'INVALID_RESET_LINK',
]);

/** A file that couldn't be sent or read; its message is already in words for the person. */
export class FileError extends Error {
  /** The API's answer, when there was one. */
  status?: number;
}

/** The request never got an answer: what Expo's fetch says then, and React Native's. */
const lostConnection = (err: unknown) =>
  err instanceof Error && /^(fetch failed|network request failed)/i.test(err.message);

/**
 * The server's own message for a user error (wrong password, an email that already has an account,
 * or a Google sign-in it couldn't confirm), that Ogdan couldn't be reached, otherwise the fallback.
 */
export function messageFromError(
  err: unknown,
  fallback = messagesFor().common.unreachable,
): string {
  if (CombinedGraphQLErrors.is(err)) {
    const first = err.errors[0];
    const code = String(first?.extensions?.code ?? '');
    if ((USER_CODES.has(code) || code.startsWith('GOOGLE_')) && first?.message)
      return first.message;
  }
  // The connection, not what was being done: say that, as the website does.
  if (lostConnection(err)) return messagesFor().common.unreachable;
  return err instanceof FileError || err instanceof ToldError ? err.message : fallback;
}

/** The API's error code (extensions.code), e.g. 'ACCOUNT_EXISTS', or null. */
export function codeFromError(err: unknown): string | null {
  if (!CombinedGraphQLErrors.is(err)) return null;
  const code = err.errors[0]?.extensions?.code;
  return typeof code === 'string' ? code : null;
}

/** More about it (extensions.reason), e.g. 'NOTHING_FITS', or null. */
export function reasonFromError(err: unknown): string | null {
  const reason = CombinedGraphQLErrors.is(err) ? err.errors[0]?.extensions?.reason : null;
  return typeof reason === 'string' ? reason : null;
}

/** What failed, unless the API never answered: then it's the connection, and that is said instead. */
export const failureFrom = (err: unknown, failed: string): string =>
  messageFromError(err, codeFromError(err) ? failed : undefined);

/**
 * Development builds only: every failed request is written to the Expo terminal with the API
 * address, the operation and the full error. People using the app only ever see the plain message.
 */
export function logRequestError(operation: string, err: unknown): void {
  if (!__DEV__) return;
  const detail = CombinedGraphQLErrors.is(err)
    ? err.errors.map((e) => `${String(e.extensions?.code ?? 'ERROR')}: ${e.message}`).join('\n')
    : err instanceof Error
      ? `${err.name}: ${err.message}`
      : String(err);
  console.warn(`[ogdan] ${operation} failed · API ${API_URL}\n${detail}`);
}

/** The API says the viewer may no longer see this (or is signed out), unlike a refresh that failed. */
export const lostAccess = (err: unknown) =>
  ['FORBIDDEN', 'UNAUTHENTICATED'].includes(codeFromError(err) ?? '');
