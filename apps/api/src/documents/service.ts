import type { Db } from '../db.js';
import type { Prisma, PrivateDocumentType } from '../generated/prisma/client.js';
import type { Storage } from '../storage.js';

export const MAX_DOCUMENTS = 20;
export const MAX_FILES = 10;
const MAX_FIELD = 200;
const MAX_NOTES = 2000;

/**
 * The private documents one person can see on a trip: their own, and those shared with them.
 * Every read for a viewer goes through this. Nothing else may query PrivateDocument for display:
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
  files: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.PrivateDocumentInclude;

/** The stored files of these documents. Read them before deleting the rows. */
export const documentFiles = (db: Db, document: Prisma.PrivateDocumentWhereInput) =>
  db.privateDocumentFile.findMany({ where: { document }, select: { storageKey: true } });

/** Removes stored files whose rows are gone. One that fails is logged, not thrown. */
export const deleteStored = (storage: Storage, files: { storageKey: string }[]) =>
  Promise.all(
    files.map((f) =>
      storage
        .delete(f.storageKey)
        .catch((err) => console.warn('Could not delete stored file', f.storageKey, err)),
    ),
  );

export class DocumentInputError extends Error {}

interface DocumentInput {
  type: PrivateDocumentType;
  issuer?: string | null;
  number?: string | null;
  phone?: string | null;
  validFrom?: Date | null;
  validUntil?: Date | null;
  notes?: string | null;
  sharedWithAll?: boolean;
  sharedWithIds?: string[];
}

function text(value: string | null | undefined, max = MAX_FIELD) {
  const v = value?.trim() || null;
  if (v && v.length > max) throw new DocumentInputError(`Keep each field under ${max} characters.`);
  return v;
}

/** The input as columns, and who it is shared with by name. */
export function toDocumentData(input: DocumentInput, ownerId: string, memberIds: Set<string>) {
  const validFrom = input.validFrom ?? null;
  const validUntil = input.validUntil ?? null;
  if (validFrom && validUntil && validUntil < validFrom)
    throw new DocumentInputError('The end date must be on or after the start date.');
  const sharedWithAll = input.sharedWithAll ?? false;
  const shareIds = sharedWithAll
    ? []
    : [...new Set(input.sharedWithIds)].filter((id) => id !== ownerId);
  if (shareIds.some((id) => !memberIds.has(id)))
    throw new DocumentInputError('Documents can only be shared with members of this trip.');
  return {
    data: {
      type: input.type,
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
