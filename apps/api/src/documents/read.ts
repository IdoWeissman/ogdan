import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { sessionFromRequest } from '../auth/session.js';
import {
  aiConfig,
  isScanned,
  MAX_AI_IMAGE,
  MAX_AI_PDF,
  pdfText,
  sniff,
  tripContext,
  type SourceKind,
} from '../bookings/parse/index.js';
import { pdfRows } from '../bookings/parse/layout.js';
import { readMail } from '../bookings/parse/msg.js';
import { singleFile, uploadError } from '../bookings/upload.js';
import { takeAi } from '../assistant/usage.js';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import { fitsAi, mayAsk, type AiConfig, type AiFile } from '../lib/claudeJson.js';
import type { Storage } from '../storage.js';
import { getPrivateFile } from './sealed.js';
import { DAMAGED_FILE } from './upload.js';
import { vaultFor } from './vault.js';
import {
  INSURANCE_FIELDS,
  readInsurance,
  rowsOfText,
  type InsuranceDetails,
  type Rows,
  type TripDates,
} from './insurance.js';
import { askInsurance, type AiSource } from './insuranceAi.js';

const READS_LIMIT =
  'The AI has read as many files as it can today. Fill it in yourself, or try again tomorrow.';

/** Pages looked at: the details are on the first ones, the rest is terms. */
const PAGES = 10;
/** Pictures in an email smaller than this are logos and icons. */
const MIN_IMAGE = 20 * 1024;

interface Contents {
  rows: Rows;
  /** What the AI would get, or null when the file is too large for it. */
  ai: AiSource | null;
}

const pdfContents = async (buf: Buffer) => ({
  // An unreadable PDF has no rows; the AI may still see its pages.
  rows: await pdfRows(buf, { pages: PAGES, rtl: true }).catch(() => []),
  text: await pdfText(buf).catch(() => ''),
});

async function contentsOf(buf: Buffer, kind: SourceKind): Promise<Contents> {
  if (kind === 'PDF') {
    const { rows, text } = await pdfContents(buf);
    return {
      rows,
      ai:
        buf.length > MAX_AI_PDF || !(await fitsAi([buf]))
          ? null
          : {
              files: [{ mediaType: 'application/pdf', data: buf }],
              body: null,
              text: isScanned(text) ? null : [text, ...rows.map((r) => r.join(' '))].join('\n'),
            },
    };
  }
  if (kind === 'IMAGE') {
    const mediaType = buf[0] === 0x89 ? 'image/png' : 'image/jpeg';
    return {
      rows: [],
      ai:
        buf.length > MAX_AI_IMAGE
          ? null
          : { files: [{ mediaType, data: buf }], body: null, text: null },
    };
  }
  const mail = await readMail(buf);
  const html = typeof mail.html === 'string' ? mail.html : '';
  const body = [mail.subject, mail.text ?? html.replace(/<[^>]+>/g, ' ')]
    .filter(Boolean)
    .join('\n');
  // The policy is usually attached, and says more than the email about it. What an attachment is
  // comes from its bytes: some senders call a PDF "octet-stream".
  const files = mail.attachments.flatMap(({ content }): AiFile[] => {
    const mime = sniff(content)?.mime;
    if (mime === 'application/pdf' && content.length <= MAX_AI_PDF)
      return [{ mediaType: mime, data: content }];
    if (mime !== 'image/png' && mime !== 'image/jpeg') return [];
    return content.length >= MIN_IMAGE && content.length <= MAX_AI_IMAGE
      ? [{ mediaType: mime, data: content }]
      : [];
  });
  const sent = files.slice(0, 5);
  const pdfs = sent.filter((f) => f.mediaType === 'application/pdf');
  const fits = await fitsAi(pdfs.map((f) => f.data));
  const attached = await Promise.all(pdfs.map((f) => pdfContents(f.data)));
  const rows = [...attached.flatMap((p) => p.rows), ...rowsOfText(body)];
  return {
    rows,
    ai: fits
      ? {
          files: sent,
          body,
          text: [body, ...attached.map((p) => p.text), ...rows.map((r) => r.join(' '))].join('\n'),
        }
      : null,
  };
}

export interface ReadResult extends InsuranceDetails {
  /** The AI could read this file, if the person agrees to send it. */
  canAskAi: boolean;
  /** The AI is on, but this file is over its size limit. */
  tooLargeForAi: boolean;
}

/**
 * Reads a policy with rules, or with `ask` by the AI too. Null when the AI gave no answer, 'limit'
 * when today's limit is reached.
 */
export async function readPolicy(
  buf: Buffer,
  kind: SourceKind,
  { ai, ask, trip }: { ai: AiConfig | null; ask: boolean; trip: TripDates | null },
): Promise<ReadResult | 'limit' | null> {
  const contents = await contentsOf(buf, kind);
  const rules = readInsurance(contents.rows, trip);
  const can = { canAskAi: !!ai && !!contents.ai, tooLargeForAi: !!ai && !contents.ai };
  if (!ask || !ai || !contents.ai) return { ...rules, ...can };
  if (!(await mayAsk(ai))) return 'limit';
  const answer = await askInsurance(ai, contents.ai, trip);
  if (!answer) return null;
  // The rules fill what the AI left out, but it had seen the same words and didn't take them.
  const merged = { ...answer, toCheck: [...answer.toCheck] };
  for (const f of INSURANCE_FIELDS)
    if (merged[f] === null && rules[f] !== null) {
      merged[f] = rules[f];
      merged.toCheck.push(f);
    }
  return { ...merged, ...can };
}

/** CI's screenshots have no key: a prepared answer shows what happens after agreeing. */
export const demoAi: Omit<AiConfig, 'allow'> = {
  apiKey: 'demo',
  model: 'demo',
  fetch: async () =>
    Response.json({
      input_tokens: 0, // the answer to how long a PDF is
      id: 'demo',
      type: 'message',
      role: 'assistant',
      model: 'demo',
      stop_reason: 'end_turn',
      usage: { input_tokens: 0, output_tokens: 0 },
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            ...Object.fromEntries(INSURANCE_FIELDS.map((f) => [f, { value: '', quote: '' }])),
            phone: { value: '+1 202 555 0143', quote: 'If you need help: +1 202 555 0143' },
          }),
        },
      ],
    }),
};

/**
 * POST /api/trips/:tripId/documents/read  (multipart)
 * Reads the insurance details out of a file, for its owner's form. Nothing is saved or logged.
 *   file | fileId   a file being added (not stored here), or one of their own saved documents'
 *   type            what the form says it is: only INSURANCE is read
 *   ai=yes          the person agreed to send this file to the AI; without it no file ever is
 */
export function documentReadRouter(
  env: Env,
  db: Db,
  storage: Storage,
  fetchOverride?: typeof fetch,
) {
  const router = Router();
  const aiFor = (userId: string): AiConfig | null => {
    const allow = () => takeAi(db, env, userId, 'reads');
    if (env.ASSISTANT_DRIVER === 'demo') return { ...demoAi, allow };
    const ai = aiConfig(env, allow);
    return ai && { ...ai, ...(fetchOverride && { fetch: fetchOverride }) };
  };

  // Reading costs more than storing, and the AI costs money.
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many files at once. Try again in a minute.' },
  });
  router.post('/api/trips/:tripId/documents/read', limit, singleFile(), async (req, res) => {
    const userId = await sessionFromRequest(req, env.JWT_SECRET, db);
    if (!userId) {
      res.status(401).json({ error: 'You must be signed in.' });
      return;
    }
    const tripId = String(req.params.tripId);
    const member = await db.tripMember
      .findUnique({ where: { tripId_userId: { tripId, userId } }, include: { trip: true } })
      .catch(() => null);
    if (!member) {
      res.status(403).json({ error: 'You do not have access to this trip.' });
      return;
    }
    const fields = (req.body ?? {}) as { fileId?: unknown; type?: unknown; ai?: unknown };
    if (fields.type !== 'INSURANCE') {
      res.status(400).json({ error: 'Only travel insurance can be filled in from a file.' });
      return;
    }
    let buf = req.file?.buffer ?? null;
    if (!buf && typeof fields.fileId === 'string') {
      const file = await db.privateDocumentFile
        .findFirst({ where: { id: fields.fileId, document: { ownerId: userId, tripId } } })
        .catch(() => null);
      buf = file && (await getPrivateFile(vaultFor(env), storage, file.storageKey));
      if (!buf) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
    }
    if (!buf) {
      res.status(400).json({ error: 'Choose a file to upload.' });
      return;
    }
    const detected = sniff(buf);
    if (!detected) {
      res.status(415).json({ error: DAMAGED_FILE });
      return;
    }
    const { startDate, endDate } = tripContext(member.trip);
    const result = await readPolicy(buf, detected.kind, {
      ai: aiFor(userId),
      ask: fields.ai === 'yes',
      trip: { startDate, endDate },
    });
    if (result === 'limit') {
      res.status(429).json({ error: READS_LIMIT });
      return;
    }
    if (!result) {
      res.status(502).json({ error: "The AI couldn't read this file. Please try again." });
      return;
    }
    res.json(result);
  });
  router.use(uploadError);
  return router;
}
