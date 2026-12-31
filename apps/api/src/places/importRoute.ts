import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { countTokens, takeAi } from '../assistant/usage.js';
import { sessionFromRequest } from '../auth/session.js';
import { MAX_AI_IMAGE, sniff } from '../bookings/parse/index.js';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import { localeFromHeader } from '../i18n/locale.js';
import type { AiFile } from '../lib/claudeJson.js';
import type { PlacesClient } from './google.js';
import { importPlaces, type Missed } from './importPlaces.js';
import { MAX_TEXT, placesAi } from './readPlaces.js';

const PICTURES_ONLY = 'Only screenshots and photos (PNG or JPG) can be read for places.';
const TOO_LARGE = 'Pictures can be up to 5 MB.';

/** Google Maps links ask no AI but cost up to 15 searches, so a person's day has a limit too. */
const DAILY = 40;

const FAILED: Record<Missed, [number, string]> = {
  limit: [
    429,
    'You’ve reached today’s limit for reading places. Try again tomorrow, or share places from Google Maps.',
  ],
  link: [
    422,
    'Ogdan can’t open that link. Paste the words of the post or page, or add a screenshot of it.',
  ],
  off: [422, 'Only links to places on Google Maps can be read on this server.'],
  unanswered: [502, "The AI couldn't read this. Please try again."],
};

/**
 * POST /api/trips/:tripId/places/read  (multipart: "text", and one picture as "file")
 * With "linksOnly" only its Google Maps links are read, never with the AI: nobody pressed Find yet.
 * Finds the places in what someone shared. Editors and owners only. Nothing is stored; the ones
 * chosen are added with importPlaces (GraphQL).
 */
export function placesImportRouter(
  env: Env,
  db: Db,
  places: PlacesClient | null,
  fetchOverride?: typeof fetch,
) {
  const router = Router();
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many at once. Try again in a minute.' },
  });
  const daily = rateLimit({
    windowMs: 24 * 60 * 60_000,
    limit: DAILY,
    standardHeaders: false,
    legacyHeaders: false,
    keyGenerator: async (req) =>
      (await sessionFromRequest(req, env.JWT_SECRET, db)) ?? ipKeyGenerator(req.ip ?? ''),
    message: { error: 'That’s as much as you can import today. Try again tomorrow.' },
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_AI_IMAGE, files: 1, fields: 5, fieldSize: 200_000 },
  }).single('file');

  router.post('/api/trips/:tripId/places/read', limit, daily, async (req, res) => {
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
      res.status(403).json({ error: 'Your role does not allow this action.' });
      return;
    }
    const refused = await new Promise<unknown>((done) => upload(req, res, done));
    if (refused) {
      const tooLarge = refused instanceof multer.MulterError && refused.code === 'LIMIT_FILE_SIZE';
      res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? TOO_LARGE : PICTURES_ONLY });
      return;
    }
    const { text: given, linksOnly } = (req.body ?? {}) as { text?: unknown; linksOnly?: unknown };
    const text = typeof given === 'string' ? given.trim() : '';
    if (text.length > MAX_TEXT) {
      res
        .status(400)
        .json({ error: 'That text is too long. Paste only the part with the places.' });
      return;
    }
    let image: AiFile | null = null;
    if (req.file) {
      const mime = sniff(req.file.buffer)?.mime;
      if (mime !== 'image/png' && mime !== 'image/jpeg') {
        res.status(415).json({ error: PICTURES_ONLY });
        return;
      }
      image = { mediaType: mime, data: req.file.buffer };
    }
    if (!text && !image) {
      res.status(400).json({ error: 'Paste some text or a link, or add a screenshot.' });
      return;
    }

    const ai = placesAi(env, () => takeAi(db, env, userId, 'imports'), fetchOverride);
    const result = await importPlaces({ text, image, linksOnly: !!linksOnly }, member.trip, {
      db,
      places,
      language: localeFromHeader(req.headers['accept-language']),
      fetch: fetchOverride,
      ai: ai && {
        ...ai,
        onUsage: (usage) => void countTokens(db, userId, usage).catch(console.error),
      },
    });
    if ('failed' in result) {
      const [status, error] = FAILED[result.failed];
      res.status(status).json({ error });
      return;
    }
    res.json(result);
  });
  return router;
}
