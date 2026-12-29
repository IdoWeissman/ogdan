import type { Prisma, PrivateDocumentType } from '../generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

export const MAX_DOCUMENTS = 20;
export const MAX_FILES = 10;
const MAX_FIELD = 200;
const MAX_NOTES = 2000;

/** Someone's own private documents, on every trip of theirs: to use one again on another trip. */
export const ownDocuments = (viewerId: string): Prisma.PrivateDocumentWhereInput => ({
  ownerId: viewerId,
});

/**
 * The private documents one person can see on a trip: their own, and those shared with them.
 * Every read for a viewer goes through this or `ownDocuments`. Nothing else may query
 * PrivateDocument for display:
 * the trip assistant, MCP tools, importer and calendar feed never touch the table (ADR 0004).
 */
export const visibleDocuments = (
  tripId: string,
  viewerId: string,
): Prisma.PrivateDocumentWhereInput => ({
  tripId,
  OR: [{ ownerId: viewerId }, { sharedWithAll: true }, { shares: { some: { userId: viewerId } } }],
});

export const documentInclude = {
  shares: true,
  seen: true,
  files: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.PrivateDocumentInclude;

/**
 * Holds these documents until the transaction ends, so a file added at the same moment is either
 * counted here or refused. Returns how many there are.
 */
export const lockDocuments = async (tx: Tx, where: Prisma.PrivateDocumentWhereInput) =>
  (await tx.privateDocument.updateMany({ where, data: { updatedAt: new Date() } })).count;

/** The stored files of documents about to be deleted, in the transaction that deletes the rows. */
export async function filesToDelete(tx: Tx, document: Prisma.PrivateDocumentWhereInput) {
  await lockDocuments(tx, document);
  return tx.privateDocumentFile.findMany({ where: { document }, select: { storageKey: true } });
}

export class DocumentInputError extends Error {}

interface DocumentInput {
  type?: PrivateDocumentType | null;
  title?: string | null;
  issuer?: string | null;
  number?: string | null;
  phone?: string | null;
  validFrom?: Date | null;
  validUntil?: Date | null;
  notes?: string | null;
  sharedWithAll?: boolean | null;
  sharedWithIds?: string[] | null;
}

function text(value: string | null | undefined, max = MAX_FIELD) {
  const v = value?.trim() || null;
  if (v && v.length > max) throw new DocumentInputError(`Keep each field under ${max} characters.`);
  return v;
}

/** The input as columns, and who it is shared with by name. */
export function toDocumentData(input: DocumentInput, ownerId: string, memberIds: Set<string>) {
  if (!input.type) throw new DocumentInputError('Choose what the document is.');
  const validFrom = input.validFrom ?? null;
  const validUntil = input.validUntil ?? null;
  if (validFrom && validUntil && validUntil < validFrom)
    throw new DocumentInputError('The end date must be on or after the start date.');
  const title = text(input.title);
  if (input.type === 'OTHER' && !title) throw new DocumentInputError('Give the document a name.');
  const sharedWithAll = input.sharedWithAll ?? false;
  const shareIds = sharedWithAll
    ? []
    : [...new Set(input.sharedWithIds ?? [])].filter((id) => id !== ownerId);
  if (shareIds.some((id) => !memberIds.has(id)))
    throw new DocumentInputError('Documents can only be shared with members of this trip.');
  return {
    data: {
      type: input.type,
      title,
      issuer: text(input.issuer),
      number: text(input.number),
      phone: text(input.phone),
      validFrom,
      validUntil,
      notes: text(input.notes, MAX_NOTES),
      sharedWithAll,
    },
    shareIds,
  };
}
