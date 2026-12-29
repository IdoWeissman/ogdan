import type { Storage } from '../storage.js';
import type { Vault } from './vault.js';

/** What people type into a private document. Its type, dates and sharing stay readable: queries use them. */
export const TEXT_FIELDS = ['title', 'issuer', 'number', 'phone', 'notes'] as const;
export type TextField = (typeof TEXT_FIELDS)[number];
type Texts = Partial<Record<TextField, string | null>>;

const textPlace = (documentId: string, field: TextField) => `document:${documentId}:${field}`;
const namePlace = (storageKey: string) => `name:${storageKey}`;
const filePlace = (storageKey: string) => `file:${storageKey}`;

/** The same data with its typed texts encrypted, for the document with this id. */
export function sealDocument<T extends Texts>(vault: Vault, id: string, data: T): T {
  const sealed: Texts = {};
  for (const f of TEXT_FIELDS) {
    const text = data[f];
    if (text) sealed[f] = vault.sealText(text, textPlace(id, f));
  }
  return { ...data, ...sealed };
}

export const openField = (
  vault: Vault,
  document: { id: string } & Record<TextField, string | null>,
  field: TextField,
) => {
  const stored = document[field];
  return stored === null ? null : vault.openText(stored, textPlace(document.id, field));
};

export const sealFileName = (vault: Vault, storageKey: string, name: string) =>
  vault.sealText(name, namePlace(storageKey));
export const openFileName = (vault: Vault, file: { storageKey: string; fileName: string }) =>
  vault.openText(file.fileName, namePlace(file.storageKey));

/** Stores a private file encrypted; the file store isn't told what it is either. */
export const putPrivateFile = (vault: Vault, storage: Storage, storageKey: string, body: Buffer) =>
  storage.put(storageKey, vault.sealFile(body, filePlace(storageKey)), 'application/octet-stream');

/** A private file's own bytes, or null when it isn't in the store. */
export async function getPrivateFile(vault: Vault, storage: Storage, storageKey: string) {
  const stored = await storage.get(storageKey);
  return stored && vault.openFile(stored, filePlace(storageKey));
}
