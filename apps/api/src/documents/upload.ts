import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { sessionFromRequest } from '../auth/session.js';
import { sniff } from '../bookings/parse/index.js';
import { singleFile, UNSUPPORTED_FILE, uploadedName, uploadError } from '../bookings/upload.js';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import type { Storage } from '../storage.js';
import { MAX_FILES } from './service.js';

/**
 * POST /api/documents/:documentId/files  (multipart, field "file", one file per request)
 * Adds a file to the signed-in person's own private document. Unlike a booking's file it is only
 * stored: no text is read from it, and nothing is sent to the importer or its AI.
 */
export function documentUploadRouter(env: Env, db: Db, storage: Storage) {
  const router = Router();
  router.post('/api/documents/:documentId/files', singleFile(), async (req, res) => {
    const userId = await sessionFromRequest(req, env.JWT_SECRET, db);
    if (!userId) {
      res.status(401).json({ error: 'You must be signed in.' });
      return;
    }
    const documentId = String(req.params.documentId);
    const document = await db.privateDocument
      .findFirst({
        where: { id: documentId, ownerId: userId },
        include: { _count: { select: { files: true } } },
      })
      .catch(() => null);
    if (!document) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    if (document._count.files >= MAX_FILES) {
      res.status(400).json({ error: `A document can hold up to ${MAX_FILES} files.` });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Choose a file to upload.' });
      return;
    }
    const detected = sniff(req.file.buffer);
    if (!detected) {
      res.status(415).json({ error: UNSUPPORTED_FILE });
      return;
    }

    const fileName = uploadedName(req.file);
    const storageKey = `private-documents/${documentId}/${randomUUID()}/${fileName}`;
    await storage.put(storageKey, req.file.buffer, detected.mime);
    try {
      const file = await db.privateDocumentFile.create({
        data: {
          documentId,
          fileName,
          mimeType: detected.mime,
          sizeBytes: req.file.size,
          storageKey,
        },
      });
      res.status(201).json({ id: file.id });
    } catch (err) {
      // The document was deleted meanwhile: don't leave its file behind.
      await storage.delete(storageKey).catch(() => undefined);
      throw err;
    }
  });
  router.use(uploadError);
  return router;
}
