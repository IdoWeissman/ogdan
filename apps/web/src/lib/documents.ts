import type { PrivateDocumentInput, PrivateDocumentType } from '../gql/graphql';
import { MAX_UPLOAD_BYTES } from './bookings';
import { getLocale, intlLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';

/**
 * Private documents (rules §2 · 08, ADR 0004), shared by the web and phone app. A new type is a
 * value in the API's PrivateDocumentType, an entry here and its words in the `documents` area.
 */
type DetailField = 'issuer' | 'number' | 'phone' | 'validity' | 'notes';
export const DOCUMENT_TYPES: Record<PrivateDocumentType, { code: string; fields: DetailField[] }> =
  {
    INSURANCE: { code: 'INS', fields: ['issuer', 'number', 'phone', 'validity', 'notes'] },
  };

interface DocumentLike {
  type: PrivateDocumentType;
  isMine: boolean;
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
  type: PrivateDocumentType;
  issuer: string;
  number: string;
  phone: string;
  validFrom: string;
  validUntil: string;
  notes: string;
  audience: Audience;
  sharedWithIds: string[];
}

export const newDocument = (type: PrivateDocumentType): DocumentFormState => ({
  type,
  issuer: '',
  number: '',
  phone: '',
  validFrom: '',
  validUntil: '',
  notes: '',
  audience: 'ME',
  sharedWithIds: [],
});

export const documentFormFrom = (d: DocumentLike): DocumentFormState => ({
  type: d.type,
  issuer: d.issuer ?? '',
  number: d.number ?? '',
  phone: d.phone ?? '',
  validFrom: d.validFrom ?? '',
  validUntil: d.validUntil ?? '',
  notes: d.notes ?? '',
  audience: d.sharedWithAll ? 'ALL' : d.sharedWith.length ? 'SOME' : 'ME',
  sharedWithIds: d.sharedWith.map((u) => u.id),
});

/** What still stops the form from being saved, or null. */
export function documentProblem(
  f: DocumentFormState,
  fileCount: number,
): 'empty' | 'dates' | 'people' | null {
  if (!f.issuer.trim() && !f.number.trim() && !f.phone.trim() && fileCount === 0) return 'empty';
  if (f.validFrom && f.validUntil && f.validUntil < f.validFrom) return 'dates';
  if (f.audience === 'SOME' && f.sharedWithIds.length === 0) return 'people';
  return null;
}

export const toDocumentInput = (f: DocumentFormState): PrivateDocumentInput => ({
  type: f.type,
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
  if (d.sharedWithAll) return t.everyone;
  return d.sharedWith.length ? t.sharedCount(d.sharedWith.length) : t.onlyYou;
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
