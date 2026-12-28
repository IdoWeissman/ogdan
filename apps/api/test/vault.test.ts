import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/config.js';
import { vaultFor } from '../src/documents/vault.js';

const vault = vaultFor({ DOCUMENTS_KEY: 'a'.repeat(44) });
const other = vaultFor({ DOCUMENTS_KEY: 'b'.repeat(44) });

describe('vault', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => void vi.restoreAllMocks());

  it('gives back text and files, and shows nothing of them when stored', () => {
    const text = vault.sealText('דרכון X0000000', 'here');
    expect(text).not.toContain('X0000000');
    expect(vault.openText(text, 'here')).toBe('דרכון X0000000');
    const file = Buffer.from([0x25, 0x50, 0x44, 0x46, 0, 255, 1]);
    const sealed = vault.sealFile(file, 'here');
    expect(sealed.includes(file)).toBe(false);
    expect(vault.openFile(sealed, 'here')).toEqual(file);
  });

  it('never stores the same text the same way twice', () => {
    expect(vault.sealText('X0000000', 'here')).not.toBe(vault.sealText('X0000000', 'here'));
  });

  it('refuses another key, another place and changed bytes', () => {
    const text = vault.sealText('X0000000', 'here');
    const file = vault.sealFile(Buffer.from('X0000000'), 'here');
    const locked = /can't be opened/;
    expect(() => other.openText(text, 'here')).toThrow(locked);
    expect(() => other.openFile(file, 'here')).toThrow(locked);
    expect(() => vault.openText(text, 'there')).toThrow(locked);
    expect(() => vault.openFile(file, 'there')).toThrow(locked);
    file[file.length - 1]! ^= 1;
    expect(() => vault.openFile(file, 'here')).toThrow(locked);
    expect(() => vault.openText(text.slice(0, 30), 'here')).toThrow(locked);
  });

  it('opens what was stored before encryption', () => {
    expect(vault.openText('X0000000', 'here')).toBe('X0000000');
    expect(vault.openFile(Buffer.from('%PDF-1.4'), 'here').toString()).toBe('%PDF-1.4');
  });

  it('needs a key in production, and ignores spaces pasted around it', () => {
    const base = {
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      JWT_SECRET: 'x'.repeat(32),
      NODE_ENV: 'production',
    };
    expect(() => loadEnv(base)).toThrow(/DOCUMENTS_KEY/);
    expect(() => vaultFor(base)).toThrow(/DOCUMENTS_KEY/);
    expect(loadEnv({ ...base, DOCUMENTS_KEY: 'a'.repeat(44) }).DOCUMENTS_KEY).toHaveLength(44);
    // The seed runs before the server and must refuse it too, or it encrypts with a key that never starts.
    expect(() => vaultFor({ ...base, DOCUMENTS_KEY: 'short' })).toThrow(/at least 32/);
    expect(() => loadEnv({ ...base, DOCUMENTS_KEY: 'short' })).toThrow(/at least 32/);
    const spaced = { ...base, DOCUMENTS_KEY: ` ${'a'.repeat(44)}\n` };
    expect(vaultFor(spaced).textPrefix).toBe(vault.textPrefix);
    expect(vaultFor(loadEnv(spaced)).textPrefix).toBe(vault.textPrefix);
  });
});
