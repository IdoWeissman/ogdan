/** Settings the private documents key comes from: the environment, checked or not (the seed). */
export interface KeySettings {
  NODE_ENV?: string | undefined;
  DOCUMENTS_KEY?: string | undefined;
}

/** For development and tests only: it is public, so it protects nothing. */
const DEVELOPMENT_KEY = 'ogdan-development-documents-key-not-a-secret';
const MIN_LENGTH = 32;

/** The key set on purpose, or null. Spaces pasted around it don't count. */
export const ownDocumentsKey = (env: KeySettings) => env.DOCUMENTS_KEY?.trim() || null;

/** The key to encrypt private documents with. Production has none unless DOCUMENTS_KEY is set. */
export function documentsKey(env: KeySettings): string {
  const own = ownDocumentsKey(env);
  if (own && own.length < MIN_LENGTH)
    throw new Error(`DOCUMENTS_KEY must be at least ${MIN_LENGTH} characters.`);
  if (!own && env.NODE_ENV === 'production')
    throw new Error(
      'DOCUMENTS_KEY is not set. Private documents are encrypted with it; see "Private documents key" in README.md.',
    );
  return own ?? DEVELOPMENT_KEY;
}
