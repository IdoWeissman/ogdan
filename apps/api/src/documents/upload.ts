import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { sessionFromRequest } from '../auth/session.js';
import { sniff } from '../bookings/parse/index.js';
import { singleFile, uploadedName, uploadError } from '../bookings/upload.js';
import type { Env } from '../config.js';
import { isUniqueViolation, type Db } from '../db.js';
import { deleteStored, type Storage } from '../storage.js';
import { putPrivateFile, sealFileName } from './sealed.js';
import { lockDocuments, MAX_FILES } from './service.js';
import { vaultFor } from './vault.js';

export const DAMAGED_FILE =
  'This file is damaged, or isn’t the kind its name says. Attach another copy of it.';

/**
 * POST /api/documents/:documentId/files  (multipart, field "file", one file per request; an "id"
 * made by the client, so that sending it again after a lost answer doesn't store it twice)
 * Adds a file to the signed-in person's own private document. Unlike a booking's file it is only
 * stored: nothing is read from it here (`read.ts` reads one, when its owner asks).
 */
export function documentUploadRouter(env: Env, db: Db, storage: Storage) {
  const router = Router();
  const vault = vaultFor(env);
  router.post('/api/documents/:documentId/files', singleFile(), async (req, res) => {
    const userId = await sessionFromRequest(req, env.JWT_SECRET, db);
    if (!userId) {
      res.status(401).json({ error: 'You must be signed in.' });
      return;
    }
    const documentId = String(req.params.documentId);
    // Owning a document means being on its trip: it goes with the membership.
    const document = await db.privateDocument
      .findFirst({ where: { id: documentId, ownerId: userId }, select: { id: true } })
      .catch(() => null);
    if (!document) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Choose a file to upload.' });
      return;
    }
    const given = z.uuid().safeParse((req.body as { id?: unknown }).id);
    const id = given.success ? given.data : randomUUID();
    /** Stored already by a try whose answer was lost. */
    const again = () => db.privateDocumentFile.findFirst({ where: { id, documentId } });
    if (given.success && (await again())) {
      res.status(201).json({ id });
      return;
    }
    const detected = sniff(req.file.buffer);
    if (!detected) {
      res.status(415).json({ error: DAMAGED_FILE });
      return;
    }

    const mimeType = detected.mime;
    const fileName = uploadedName(req.file, mimeType);
    const sizeBytes = req.file.size;
    const storageKey = `private-documents/${documentId}/${randomUUID()}`;
    await putPrivateFile(vault, storage, storageKey, req.file.buffer);
    let saved: { id: string } | 'gone' | 'full' | 'stored';
    try {
      saved = await db.$transaction(async (tx) => {
        if (!(await lockDocuments(tx, { id: documentId }))) return 'gone';
        // Both tries arrived together, and the other one is done by now.
        if (await tx.privateDocumentFile.count({ where: { id, documentId } })) return 'stored';
        if ((await tx.privateDocumentFile.count({ where: { documentId } })) >= MAX_FILES)
          return 'full';
        return tx.privateDocumentFile.create({
          data: {
            id,
            documentId,
            fileName: sealFileName(vault, storageKey, fileName),
            mimeType,
            sizeBytes,
            storageKey,
            encrypted: true,
          },
        });
      });
    } catch (err) {
      await deleteStored(storage, [{ storageKey }]);
      // Both arrived together: the other one stored it.
      if (isUniqueViolation(err) && (await again())) {
        res.status(201).json({ id });
        return;
      }
      throw err;
    }
    if (typeof saved === 'object') {
      res.status(201).json({ id: saved.id });
      return;
    }
    await deleteStored(storage, [{ storageKey }]);
    if (saved === 'stored') res.status(201).json({ id });
    else if (saved === 'gone') res.status(404).json({ error: 'Document not found' });
    else res.status(400).json({ error: `A document can hold up to ${MAX_FILES} files.` });
  });
  router.use(uploadError);
  return router;
}
