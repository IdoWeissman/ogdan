import { Router } from 'express';
import { sessionFromRequest } from '../auth/session.js';
import {
  aiConfig,
  MAX_AI_PDF,
  pdfText,
  sniff,
  tripContext,
  type SourceKind,
} from '../bookings/parse/index.js';
import { pdfRows } from '../bookings/parse/layout.js';
import { readMail } from '../bookings/parse/msg.js';
import { singleFile, UNSUPPORTED_FILE, uploadError } from '../bookings/upload.js';
import type { Env } from '../config.js';
import type { Db } from '../db.js';
import type { AiConfig } from '../lib/claudeJson.js';
import type { Storage } from '../storage.js';
import {
  INSURANCE_FIELDS,
  readInsurance,
  rowsOfText,
  type InsuranceDetails,
  type Rows,
  type TripDates,
} from './insurance.js';
import { askInsurance, type AiSource } from './insuranceAi.js';

/** Pages looked at: the details are on the first ones, the rest is terms. */
const PAGES = 10;
const MAX_AI_IMAGE = 5 * 1024 * 1024;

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
    const scanned = text.replace(/\s+/g, '').length < 40;
    return {
      rows,
      ai:
        buf.length > MAX_AI_PDF
          ? null
          : {
              files: [{ mediaType: 'application/pdf', data: buf }],
              body: null,
              text: scanned ? null : [text, ...rows.map((r) => r.join(' '))].join('\n'),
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
  // The policy is usually attached, and says more than the email about it.
  const pdfs = mail.attachments
    .filter((a) => /pdf/i.test(a.contentType) && a.size <= MAX_AI_PDF)
    .slice(0, 3)
    .map((a) => a.content);
  const attached = await Promise.all(pdfs.map(pdfContents));
  const rows = [...attached.flatMap((p) => p.rows), ...rowsOfText(body)];
  return {
    rows,
    ai: {
      files: pdfs.map((data) => ({ mediaType: 'application/pdf', data })),
      body,
      text: [body, ...attached.map((p) => p.text), ...rows.map((r) => r.join(' '))].join('\n'),
    },
  };
}

export interface ReadResult extends InsuranceDetails {
  /** The AI could read this file, if the person agrees to send it. */
  canAskAi: boolean;
}

/** Reads a policy with rules, or with `ask` by the AI too. Null when the AI gave no answer. */
export async function readPolicy(
  buf: Buffer,
  kind: SourceKind,
  { ai, ask, trip }: { ai: AiConfig | null; ask: boolean; trip: TripDates | null },
): Promise<ReadResult | null> {
  const contents = await contentsOf(buf, kind).catch((): Contents => ({ rows: [], ai: null }));
  const rules = readInsurance(contents.rows, trip);
  const canAskAi = !!ai && !!contents.ai;
  if (!ask || !ai || !contents.ai) return { ...rules, canAskAi };
  const answer = await askInsurance(ai, contents.ai, trip);
  if (!answer) return null;
  // The rules only take what is labelled, so they fill what the AI left out.
  const merged = { ...answer, toCheck: [...answer.toCheck] };
  for (const f of INSURANCE_FIELDS)
    if (merged[f] === null && rules[f] !== null) {
      merged[f] = rules[f];
      if (rules.toCheck.includes(f)) merged.toCheck.push(f);
    }
  return { ...merged, canAskAi };
}

/** CI's screenshots have no key: a prepared answer shows what happens after agreeing. */
const demoAi: AiConfig = {
  apiKey: 'demo',
  model: 'demo',
  fetch: async () =>
    Response.json({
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
 *   ai=yes          the person agreed to send this file to the AI; without it no file ever is
 */
export function documentReadRouter(
  env: Env,
  db: Db,
  storage: Storage,
  fetchOverride?: typeof fetch,
) {
  const router = Router();
  const configured = aiConfig(env);
  const ai =
    env.ASSISTANT_DRIVER === 'demo'
      ? demoAi
      : configured && { ...configured, ...(fetchOverride ? { fetch: fetchOverride } : {}) };

  router.post('/api/trips/:tripId/documents/read', singleFile(), async (req, res) => {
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
    const fields = (req.body ?? {}) as { fileId?: unknown; ai?: unknown };
    let buf = req.file?.buffer ?? null;
    if (!buf && typeof fields.fileId === 'string') {
      const file = await db.privateDocumentFile
        .findFirst({ where: { id: fields.fileId, document: { ownerId: userId, tripId } } })
        .catch(() => null);
      buf = file && (await storage.get(file.storageKey));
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
      res.status(415).json({ error: UNSUPPORTED_FILE });
      return;
    }
    const { startDate, endDate } = tripContext(member.trip);
    const result = await readPolicy(buf, detected.kind, {
      ai,
      ask: fields.ai === 'yes',
      trip: { startDate, endDate },
    });
    if (!result) {
      res.status(502).json({ error: "The AI couldn't read this file. Please try again." });
      return;
    }
    res.json(result);
  });
  router.use(uploadError);
  return router;
}
