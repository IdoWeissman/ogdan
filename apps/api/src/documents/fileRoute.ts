import { Router } from 'express';
import { signFileLink, verifyFileLink } from '../auth/tokens.js';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import { translateError } from '../i18n/errors.js';
import { localeFromHeader } from '../i18n/locale.js';
import { disposition, type Storage } from '../storage.js';
import { getPrivateFile, openFileName } from './sealed.js';
import { visibleDocuments } from './service.js';
import { vaultFor } from './vault.js';

/** What a browser may show in its own window; the rest is downloaded. */
const SHOWN = new Set(['application/pdf', 'image/png', 'image/jpeg']);

/** A link that opens one private file, for one person, for 5 minutes. */
export const privateFileUrl = (env: Env, fileId: string, viewerId: string) =>
  `${env.PUBLIC_API_URL}/api/private-files/${signFileLink({ fileId, viewerId }, env.JWT_SECRET)}`;

/**
 * GET /api/private-files/:link
 * Decrypts a private document's file and sends it. The link stands in for a session, because the
 * phone app opens it in the phone's browser; who may see the document is checked again here, so
 * unsharing one also ends links already handed out.
 */
export function privateFileRouter(env: Env, db: Db, storage: Storage) {
  const router = Router();
  const vault = vaultFor(env);
  router.get('/api/private-files/:link', async (req, res) => {
    // Opened as a page, so what went wrong is said in words, not JSON.
    const refuse = (status: number, message: string) =>
      res
        .status(status)
        .type('text/plain')
        .send(translateError(message, localeFromHeader(req.headers['accept-language'])));
    res.setHeader('Cache-Control', 'private, no-store');

    const link = verifyFileLink(String(req.params.link), env.JWT_SECRET);
    if (!link) {
      refuse(410, 'This link has expired. Open the file from Ogdan again.');
      return;
    }
    const file = await db.privateDocumentFile.findUnique({
      where: { id: link.fileId },
      include: { document: { select: { id: true, tripId: true } } },
    });
    const mayOpen =
      file &&
      (await db.tripMember.count({
        where: { tripId: file.document.tripId, userId: link.viewerId },
      })) &&
      (await db.privateDocument.count({
        where: { id: file.document.id, ...visibleDocuments(file.document.tripId, link.viewerId) },
      }));
    if (!mayOpen) {
      refuse(404, 'Document not found');
      return;
    }
    try {
      const body = await getPrivateFile(vault, storage, file.storageKey);
      if (!body) {
        refuse(404, 'Document not found');
        return;
      }
      const how = SHOWN.has(file.mimeType) ? 'inline' : 'attachment';
      res.setHeader('Content-Disposition', disposition(openFileName(vault, file), how));
      res.type(file.mimeType).send(body);
    } catch (err) {
      console.error('[private documents] could not open a file', err);
      refuse(500, "This document can't be opened right now.");
    }
  });
  return router;
}
