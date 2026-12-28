import type { Db } from '../db.js';
import type { KeySettings } from './key.js';
import { TEXT_FIELDS } from './sealed.js';
import { SEALED_TEXT, vaultFor } from './vault.js';

/** The seed encrypts the demo's documents anew on each start, so they say nothing about the key. */
const NOT_DEMO = { owner: { user: { email: { not: { endsWith: '@nislope.app' } } } } };

/**
 * Stops a server or a seed whose key opens none of the documents stored encrypted: the key was
 * replaced or mistyped, or this is a local server on the real database. Going on would add
 * documents the right key can't open. On Render the previous version then stays up.
 */
export async function checkDocumentsKey(db: Db, env: KeySettings) {
  const { textPrefix } = vaultFor(env);
  const stored = async (prefix: string) =>
    !!(await db.privateDocument.findFirst({
      where: { ...NOT_DEMO, OR: TEXT_FIELDS.map((f) => ({ [f]: { startsWith: prefix } })) },
      select: { id: true },
    })) ||
    !!(await db.privateDocumentFile.findFirst({
      where: { document: NOT_DEMO, fileName: { startsWith: prefix } },
      select: { id: true },
    }));
  if ((await stored(textPrefix)) || !(await stored(SEALED_TEXT))) return;
  throw new Error(
    'DOCUMENTS_KEY is not the key the stored private documents were encrypted with. Put the backed-up key back; see "Private documents key" in README.md.',
  );
}
