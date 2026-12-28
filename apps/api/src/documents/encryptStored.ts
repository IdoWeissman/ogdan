import type { Db } from '../db.js';
import type { Storage } from '../storage.js';
import { ownDocumentsKey, type KeySettings } from './key.js';
import {
  getPrivateFile,
  openFileName,
  putPrivateFile,
  sealDocument,
  sealFileName,
  TEXT_FIELDS,
} from './sealed.js';
import { SEALED_TEXT, vaultFor, type Vault } from './vault.js';

/**
 * Encrypts what was stored before encryption existed. Safe to stop and repeat: a file is read the
 * same way before and after, and a document that changed meanwhile is skipped, for the next run.
 */
export async function encryptStored(db: Db, storage: Storage, vault: Vault) {
  const result = { documents: 0, files: 0, skipped: 0, failed: 0 };
  const failed = (id: string, err: unknown) => {
    result.failed++;
    console.error('[private documents] could not encrypt', id, err);
  };

  const documents = await db.privateDocument.findMany({
    where: {
      OR: TEXT_FIELDS.map((f) => ({
        AND: [{ [f]: { not: null } }, { NOT: { [f]: { startsWith: SEALED_TEXT } } }],
      })),
    },
  });
  for (const d of documents) {
    try {
      const plain = Object.fromEntries(
        TEXT_FIELDS.filter((f) => !d[f]?.startsWith(SEALED_TEXT)).map((f) => [f, d[f]]),
      );
      const { count } = await db.privateDocument.updateMany({
        where: { id: d.id, updatedAt: d.updatedAt },
        data: sealDocument(vault, d.id, plain),
      });
      if (count) result.documents++;
      else result.skipped++;
    } catch (err) {
      failed(d.id, err);
    }
  }

  const files = await db.privateDocumentFile.findMany({ where: { encrypted: false } });
  for (const file of files) {
    const { id, storageKey } = file;
    try {
      const body = await getPrivateFile(vault, storage, storageKey);
      if (body) await putPrivateFile(vault, storage, storageKey, body);
      const { count } = await db.privateDocumentFile.updateMany({
        where: { id },
        data: {
          encrypted: true,
          fileName: sealFileName(vault, storageKey, openFileName(vault, file)),
        },
      });
      // Deleted while it was being encrypted: don't bring its file back.
      if (!count) await storage.delete(storageKey);
      result.files += count;
    } catch (err) {
      failed(id, err);
    }
  }
  return result;
}

const MINUTE = 60_000;

/**
 * Runs encryptStored after a deploy. Not at once: the previous version still answers for a minute or
 * so, may save a document that isn't encrypted, and hands out links straight to the file store that
 * last 5 minutes. Tries again hourly while something is left.
 */
export function startEncryptingStored(env: KeySettings, db: Db, storage: Storage) {
  // The development key is public, and a local server may be looking at a real database.
  if (!ownDocumentsKey(env)) return () => undefined;
  const vault = vaultFor(env);
  let timer: NodeJS.Timeout;
  const run = async () => {
    const done = await encryptStored(db, storage, vault).catch((err: unknown) => {
      console.error('[private documents] encrypting stored ones failed', err);
      return { documents: 0, files: 0, skipped: 0, failed: 1 };
    });
    if (Object.values(done).some(Boolean))
      console.info('[private documents] encrypted what was stored before', done);
    if (done.failed || done.skipped) schedule(60 * MINUTE);
  };
  const schedule = (ms: number) => {
    timer = setTimeout(() => void run(), ms);
  };
  schedule(10 * MINUTE);
  return () => clearTimeout(timer);
}
