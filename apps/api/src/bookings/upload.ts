import { randomUUID } from 'node:crypto';
import { Router, type ErrorRequestHandler } from 'express';
import multer from 'multer';
import { sessionFromRequest } from '../auth/session.js';
import { takeAi } from '../assistant/usage.js';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import { publishTripEvent } from '../graphql/pubsub.js';
import type { Storage } from '../storage.js';
import { aiConfig, documentText, parseFile, sniff, tripContext } from './parse/index.js';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/** Keeps a readable, path-safe file name. */
export const safeFileName = (name: string) =>
  name
    .normalize('NFKC')
    // eslint-disable-next-line no-control-regex -- control characters are exactly what we strip
    .replace(/[/\\?%*:|"<>\u0000-\u001f]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120) || 'document';

/** Reads one multipart file (field "file") into memory. */
export const singleFile = () =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  }).single('file');

export const UNSUPPORTED_FILE =
  'Only PDF, email (.eml or Outlook .msg), PNG and JPG files are supported.';

/** The name as the person wrote it: multer reads the header as latin1. */
export const uploadedName = (file: Express.Multer.File) =>
  safeFileName(Buffer.from(file.originalname, 'latin1').toString('utf8'));

/** Says what was wrong with a file multer refused. */
export const uploadError: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof multer.MulterError) {
    res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      error: err.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 15 MB.' : err.message,
    });
    return;
  }
  next(err);
};

/**
 * POST /api/trips/:tripId/attachments  (multipart, field "file", one file per request)
 * Stores the file privately and returns any bookings found in it. Editors and owners only.
 */
export function uploadRouter(env: Env, db: Db, storage: Storage) {
  const router = Router();

  router.post('/api/trips/:tripId/attachments', singleFile(), async (req, res) => {
    const userId = await sessionFromRequest(req, env.JWT_SECRET, db);
    if (!userId) {
      res.status(401).json({ error: 'You must be signed in.' });
      return;
    }
    const tripId = String(req.params.tripId);
    const member = await db.tripMember
      .findUnique({ where: { tripId_userId: { tripId, userId } }, include: { trip: true } })
      .catch(() => null);
    if (!member || member.role === 'VIEWER') {
      res.status(403).json({ error: 'You can’t add documents to this trip.' });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Choose a file to upload.' });
      return;
    }
    const detected = sniff(file.buffer);
    if (!detected) {
      res.status(415).json({ error: UNSUPPORTED_FILE });
      return;
    }

    const fileName = uploadedName(file);
    const storageKey = `trips/${tripId}/${randomUUID()}/${fileName}`;
    await storage.put(storageKey, file.buffer, detected.mime);
    const attachment = await db.attachment.create({
      data: {
        tripId,
        uploadedById: userId,
        fileName,
        mimeType: detected.mime,
        sizeBytes: file.size,
        storageKey,
        extractedText: await documentText(file.buffer, detected.kind),
      },
    });
    const drafts = await parseFile(file.buffer, detected.kind, fileName, {
      ai: aiConfig(env, () => takeAi(db, env, userId, 'reads')),
      trip: tripContext(member.trip),
    });
    await publishTripEvent(tripId, 'BOOKING_CHANGED', { actorId: userId });

    res.status(201).json({
      attachment: { id: attachment.id, fileName, mimeType: detected.mime, sizeBytes: file.size },
      kind: detected.kind,
      drafts: drafts.map((d) => ({
        ...d,
        source: detected.kind,
        attachmentId: attachment.id,
        sourceName: fileName,
      })),
    });
  });

  router.use(uploadError);
  return router;
}
