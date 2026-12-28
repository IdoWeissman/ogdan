import type { PrivateDocumentInput, PrivateDocumentType } from '../gql/graphql';
import { MAX_UPLOAD_BYTES } from './bookings';
import { codeFromError } from './errors';
import { getLocale, intlLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';

/**
 * Private documents (rules §2 · 08, ADR 0004), shared by the web and phone app. A new type is a
 * value in the API's PrivateDocumentType, an entry here and its words in the `documents` area.
 */
export const DOCUMENT_CODES: Record<PrivateDocumentType, string> = {
  INSURANCE: 'INS',
  PASSPORT: 'ID',
  VISA: 'VISA',
  DRIVING_LICENCE: 'LIC',
  HEALTH: 'MED',
  OTHER: 'DOC',
};
/** The order the form offers them in. */
export const DOCUMENT_TYPE_ORDER = Object.keys(DOCUMENT_CODES) as PrivateDocumentType[];

interface DocumentLike {
  type: PrivateDocumentType;
  isMine: boolean;
  title?: string | null;
  issuer?: string | null;
  number?: string | null;
  phone?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  notes?: string | null;
  sharedWithAll: boolean;
  sharedWith: { id: string; name: string }[];
  owner: { name: string };
}

export type Audience = 'ME' | 'SOME' | 'ALL';

export interface DocumentFormState {
  /** Null until the person says what it is. */
  type: PrivateDocumentType | null;
  title: string;
  issuer: string;
  number: string;
  phone: string;
  validFrom: string;
  validUntil: string;
  notes: string;
  audience: Audience;
  sharedWithIds: string[];
}

/** The form once it is known what the document is. */
type TypedForm = DocumentFormState & { type: PrivateDocumentType };

export const newDocument = (): DocumentFormState => ({
  type: null,
  title: '',
  issuer: '',
  number: '',
  phone: '',
  validFrom: '',
  validUntil: '',
  notes: '',
  audience: 'ME',
  sharedWithIds: [],
});

/** Who the owner shares it with now. */
export const audienceOf = (d: Pick<DocumentLike, 'sharedWithAll' | 'sharedWith'>): Audience =>
  d.sharedWithAll ? 'ALL' : d.sharedWith.length ? 'SOME' : 'ME';

export const documentFormFrom = (d: DocumentLike): DocumentFormState => ({
  type: d.type,
  title: d.title ?? '',
  issuer: d.issuer ?? '',
  number: d.number ?? '',
  phone: d.phone ?? '',
  validFrom: d.validFrom ?? '',
  validUntil: d.validUntil ?? '',
  notes: d.notes ?? '',
  audience: audienceOf(d),
  sharedWithIds: d.sharedWith.map((u) => u.id),
});

/** What still stops the form from being saved, or null. */
export function documentProblem(
  f: DocumentFormState,
  fileCount: number,
): 'type' | 'title' | 'empty' | 'dates' | 'people' | null {
  if (!f.type) return 'type';
  const d = toDocumentInput({ ...f, type: f.type });
  if (f.type === 'OTHER' && !d.title) return 'title';
  if (!d.issuer && !d.number && !d.phone && fileCount === 0) return 'empty';
  if (d.validFrom && d.validUntil && d.validUntil < d.validFrom) return 'dates';
  if (f.audience === 'SOME' && f.sharedWithIds.length === 0) return 'people';
  return null;
}

export const toDocumentInput = (f: TypedForm): PrivateDocumentInput => ({
  type: f.type,
  // One typed before the type was changed isn't saved unseen.
  title: (f.type === 'OTHER' && f.title.trim()) || null,
  issuer: f.issuer.trim() || null,
  number: f.number.trim() || null,
  phone: f.phone.trim() || null,
  validFrom: f.validFrom || null,
  validUntil: f.validUntil || null,
  notes: f.notes.trim() || null,
  sharedWithAll: f.audience === 'ALL',
  // People picked before switching back to "Only me" must not be shared with.
  sharedWithIds: f.audience === 'SOME' ? f.sharedWithIds : [],
});

/** What it is: "Travel insurance", or the name its owner gave it. */
export const documentName = (d: Pick<DocumentLike, 'type' | 'title'>) =>
  d.title ?? messagesFor().documents.types[d.type].name;

/** With its year: a policy can run for one. */
const fullDate = (iso: string) =>
  new Intl.DateTimeFormat(intlLocale(), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));

/** "Mar 1, 2027 – Mar 9, 2027", "Until Mar 9, 2027", "From Mar 1, 2027", or null without dates. */
export function validityText(d: Pick<DocumentLike, 'validFrom' | 'validUntil'>): string | null {
  const t = messagesFor().documents;
  if (d.validFrom && d.validUntil) return `${fullDate(d.validFrom)} – ${fullDate(d.validUntil)}`;
  if (d.validUntil) return t.until(fullDate(d.validUntil));
  return d.validFrom ? t.from(fullDate(d.validFrom)) : null;
}

/** Who sees it, in a few words: "Only you", "You and 2 others", "Shared by Maya". */
export function audienceText(d: DocumentLike): string {
  const t = messagesFor().documents;
  if (!d.isMine) return t.sharedBy(d.owner.name);
  const audience = audienceOf(d);
  if (audience === 'ALL') return t.everyone;
  return audience === 'SOME' ? t.sharedCount(d.sharedWith.length) : t.onlyYou;
}

/** A phone number as a dialler takes it, or null when the text holds no number. */
export function telHref(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/[^\d+*#]/g, '');
  return /\d{3}/.test(digits) ? `tel:${digits.replace(/#/g, '%23')}` : null;
}

export const documentFilesPath = (documentId: string) => `/api/documents/${documentId}/files`;

/** Adds a file to a saved document; returns the stored file's id. */
export async function uploadDocumentFile(documentId: string, file: File): Promise<string> {
  const t = messagesFor().bookingText;
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(t.tooBig);
  const body = new FormData();
  body.append('file', file);
  const res = await fetch(documentFilesPath(documentId), {
    method: 'POST',
    body,
    credentials: 'include',
    headers: { 'accept-language': getLocale() },
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!res.ok || !json.id) throw new Error(json.error ?? t.uploadFailed);
  return json.id;
}

/** What the server read in a file (POST …/documents/read). */
export interface DocumentReading extends Record<ReadField, string | null> {
  toCheck: ReadField[];
  canAskAi: boolean;
  tooLargeForAi: boolean;
}
const READ_FIELDS = ['issuer', 'number', 'phone', 'validFrom', 'validUntil'] as const;
export type ReadField = (typeof READ_FIELDS)[number];

/** Only insurance is read; the other types' files are stored and nothing else. */
export const canFillIn = (type: PrivateDocumentType | null) => type === 'INSURANCE';

/**
 * Fills the form's empty fields from a file; what the person typed always stays. `before` is what an
 * earlier reading put there: the AI may correct it while the person hasn't changed it.
 */
export function fillIn(
  form: DocumentFormState,
  read: DocumentReading,
  before: Partial<Record<ReadField, string>> = {},
) {
  const filled = READ_FIELDS.filter(
    (f) => read[f] && read[f] !== form[f] && (!form[f].trim() || form[f] === before[f]),
  );
  const next = { ...form };
  for (const f of filled) next[f] = read[f]!;
  return {
    form: next,
    filled,
    values: { ...before, ...Object.fromEntries(filled.map((f) => [f, next[f]])) } as typeof before,
    toCheck: filled.filter((f) => read.toCheck.includes(f)),
    missing: READ_FIELDS.filter((f) => !next[f].trim()),
  };
}

/** What reading a file did, a sentence to a line. */
export function fillSummary(
  r: Pick<ReturnType<typeof fillIn>, 'filled' | 'toCheck' | 'missing'>,
): string[] {
  const t = messagesFor().documents;
  const words = t.types.INSURANCE;
  const names: Record<ReadField, string> = {
    issuer: words.issuer,
    number: words.number,
    phone: words.phone,
    validFrom: t.validFrom,
    validUntil: t.validUntil,
  };
  const list = (fields: ReadField[]) => fields.map((f) => names[f]).join(', ');
  return [
    r.filled.length ? t.fill.filled(list(r.filled)) : !r.missing.length && t.fill.nothingNew,
    r.toCheck.length > 0 && t.fill.check(list(r.toCheck)),
    r.missing.length > 0 && t.fill.missing(list(r.missing)),
  ].filter((line) => line !== false);
}

/** A file whose details were asked for, and what came of it. */
export interface Fill<F> {
  /** The row it is shown under: a saved file's id or the file being added. */
  row: string | F;
  name: string;
  status: 'reading' | 'done' | 'failed';
  lines: string[];
  /** Some details are missing or in doubt, and the AI could look for them. */
  offerAi: boolean;
  /** What reading this file put in the form. */
  values: Partial<Record<ReadField, string>>;
}

interface FillRequest<F> extends Pick<Fill<F>, 'row' | 'name' | 'values'> {
  /** The person agreed to send this file to the AI. */
  ai: boolean;
  read: (source: F | { fileId: string }, ai: boolean) => Promise<DocumentReading>;
  /** The form as it is once the answer comes: what is typed meanwhile counts as typed. */
  current: () => DocumentFormState;
  /** Is this file still waited for? It can be removed meanwhile. */
  wanted: () => boolean;
  onForm: (form: DocumentFormState) => void;
  onFill: (fill: Fill<F>) => void;
  messageFrom: (err: unknown, fallback: string) => string;
}

/** Reads a file and fills the form in from it, telling the form each step. */
export async function fillFromFile<F>(q: FillRequest<F>): Promise<void> {
  const { row, name, ai } = q;
  const base = { row, name, values: q.values };
  q.onFill({ ...base, status: 'reading', lines: [], offerAi: false });
  try {
    const read = await q.read(typeof row === 'string' ? { fileId: row } : row, ai);
    if (!q.wanted()) return;
    const { form, values, ...result } = fillIn(q.current(), read, ai ? q.values : {});
    q.onForm(form);
    const wanting = !ai && result.missing.length + result.toCheck.length > 0;
    const lines = fillSummary(result);
    if (wanting && read.tooLargeForAi) lines.push(messagesFor().documents.fill.tooLargeForAi);
    q.onFill({ ...base, status: 'done', lines, offerAi: wanting && read.canAskAi, values });
  } catch (err) {
    if (!q.wanted()) return;
    const why = q.messageFrom(err, messagesFor().documents.fill.failed);
    // The AI is asked again only after agreeing again.
    q.onFill({ ...base, status: 'failed', lines: [why], offerAi: ai });
  }
}

export const documentReadPath = (tripId: string) => `/api/trips/${tripId}/documents/read`;

/** What goes with the file: its type, and that the person agreed to the AI. */
export const documentReadFields = (ai: boolean): Record<string, string> => ({
  type: 'INSURANCE',
  ...(ai ? { ai: 'yes' } : {}),
});

/**
 * Reads the details in a file: one being added, or a saved one by its id. `ai` only after the
 * person agreed to send that file.
 */
export async function readDocumentFile(
  tripId: string,
  source: File | { fileId: string },
  ai: boolean,
): Promise<DocumentReading> {
  const t = messagesFor();
  const body = new FormData();
  for (const [name, value] of Object.entries(documentReadFields(ai))) body.append(name, value);
  if (source instanceof File) {
    if (source.size > MAX_UPLOAD_BYTES) throw new Error(t.bookingText.tooBig);
    body.append('file', source);
  } else body.append('fileId', source.fileId);
  const res = await fetch(documentReadPath(tripId), {
    method: 'POST',
    body,
    credentials: 'include',
    headers: { 'accept-language': getLocale() },
  });
  const json = (await res.json().catch(() => null)) as
    (DocumentReading & { error?: string }) | null;
  if (!res.ok || !json) throw new Error(json?.error ?? t.documents.fill.failed);
  return json;
}

/** Saving the form: what to save, how each client sends it, and what the form hears about it. */
interface DocumentSave<F extends { name: string }> {
  /** Null for a document that isn't saved yet. */
  id: string | null;
  form: TypedForm;
  /** Files to delete, by id, and files to upload. */
  removed: string[];
  added: F[];
  create: (input: PrivateDocumentInput) => Promise<string>;
  update: (id: string, input: PrivateDocumentInput) => Promise<unknown>;
  deleteFile: (id: string) => Promise<unknown>;
  upload: (id: string, file: F) => Promise<string>;
  /** Called as each part is done, so trying again after a failure repeats none of them. */
  onRemoved: (fileId: string) => void;
  onSaved: (id: string) => void;
  onUploaded: (file: F, fileId: string) => void;
  messageFrom: (err: unknown) => string;
}

/**
 * Saves the form one step at a time. Removed files go first: a save that also shares the document
 * must never show them to anyone.
 */
export async function saveDocument<F extends { name: string }>(s: DocumentSave<F>): Promise<void> {
  for (const fileId of s.removed) {
    try {
      await s.deleteFile(fileId);
    } catch (err) {
      // Already gone: an earlier try deleted it and its answer was lost.
      if (codeFromError(err) !== 'NOT_FOUND') throw err;
    }
    s.onRemoved(fileId);
  }
  const input = toDocumentInput(s.form);
  let id = s.id;
  if (id) await s.update(id, input);
  else id = await s.create(input);
  s.onSaved(id);
  for (const file of s.added) {
    let fileId: string;
    try {
      fileId = await s.upload(id, file);
    } catch (err) {
      throw new Error(messagesFor().documents.fileFailed(file.name, s.messageFrom(err)), {
        cause: err,
      });
    }
    s.onUploaded(file, fileId);
  }
}
