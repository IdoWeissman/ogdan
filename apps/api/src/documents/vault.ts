import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { errorWithCode } from '../graphql/errors.js';
import { documentsKey, type KeySettings } from './key.js';

/**
 * Encrypts private documents before they reach the database or the file store (ADR 0005), with
 * AES-256-GCM and a key only this server has. Every value is tied to where it is kept (`place`), so
 * one copied to another document or field doesn't open.
 *
 * Text is stored as `enc:v1:<key id>:<base64url>`, a file as `OGDANENC1:<key id>:<bytes>`; the bytes
 * are nonce, tag, then the encrypted content.
 */
export interface Vault {
  /** What stored text made with this key starts with. */
  readonly textPrefix: string;
  sealText(text: string, place: string): string;
  /** Text saved before encryption is returned as it is. */
  openText(stored: string, place: string): string;
  sealFile(body: Buffer, place: string): Buffer;
  /** A file saved before encryption is returned as it is. */
  openFile(stored: Buffer, place: string): Buffer;
}

/** What all encrypted text starts with, whichever key made it. */
export const SEALED_TEXT = 'enc:v1:';
const SEALED_FILE = Buffer.from('OGDANENC1:');
const NONCE = 12;
const TAG = 16;
const KEY_ID = 8;

const cannotOpen = (why: string) => {
  // Never the content: only which way it failed.
  console.error(`[private documents] ${why}`);
  return errorWithCode("This document can't be opened right now.", 'DOCUMENT_LOCKED');
};

function createVault(secret: string): Vault {
  const derive = (use: string, length: number) =>
    Buffer.from(hkdfSync('sha256', secret, '', `ogdan private documents ${use}`, length));
  const key = derive('encryption', 32);
  const keyId = derive('key id', KEY_ID / 2).toString('hex');
  const textPrefix = `${SEALED_TEXT}${keyId}:`;
  const filePrefix = Buffer.concat([SEALED_FILE, Buffer.from(`${keyId}:`)]);

  const seal = (plain: Buffer, place: string) => {
    const nonce = randomBytes(NONCE);
    const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(Buffer.from(place));
    const body = Buffer.concat([cipher.update(plain), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), body]);
  };
  const open = (sealed: Buffer, place: string) => {
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, NONCE), {
        authTagLength: TAG,
      })
        .setAAD(Buffer.from(place))
        .setAuthTag(sealed.subarray(NONCE, NONCE + TAG));
      return Buffer.concat([decipher.update(sealed.subarray(NONCE + TAG)), decipher.final()]);
    } catch {
      throw cannotOpen('stored data is damaged or was moved');
    }
  };
  const otherKey = () => cannotOpen('stored data was encrypted with a different DOCUMENTS_KEY');

  return {
    textPrefix,
    sealText: (text, place) => textPrefix + seal(Buffer.from(text), place).toString('base64url'),
    openText(stored, place) {
      if (!stored.startsWith(SEALED_TEXT)) return stored;
      if (!stored.startsWith(textPrefix)) throw otherKey();
      return open(Buffer.from(stored.slice(textPrefix.length), 'base64url'), place).toString();
    },
    sealFile: (body, place) => Buffer.concat([filePrefix, seal(body, place)]),
    openFile(stored, place) {
      if (!stored.subarray(0, SEALED_FILE.length).equals(SEALED_FILE)) return stored;
      if (!stored.subarray(0, filePrefix.length).equals(filePrefix)) throw otherKey();
      return open(stored.subarray(filePrefix.length), place);
    },
  };
}

const vaults = new Map<string, Vault>();

/** The vault for these settings. */
export function vaultFor(env: KeySettings): Vault {
  const secret = documentsKey(env);
  let vault = vaults.get(secret);
  if (!vault) vaults.set(secret, (vault = createVault(secret)));
  return vault;
}
