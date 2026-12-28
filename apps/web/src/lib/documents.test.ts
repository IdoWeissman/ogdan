import { describe, expect, it } from 'vitest';
import {
  audienceText,
  documentFormFrom,
  documentProblem,
  newDocument,
  telHref,
  toDocumentInput,
  validityText,
} from './documents';

const form = newDocument('INSURANCE');
const doc = {
  type: 'INSURANCE' as const,
  isMine: true,
  sharedWithAll: false,
  sharedWith: [] as { id: string; name: string }[],
  owner: { name: 'Ido' },
};
const maya = { id: 'm', name: 'Maya' };

describe('private documents', () => {
  it('starts private', () => {
    expect(toDocumentInput(form)).toMatchObject({ sharedWithAll: false, sharedWithIds: [] });
  });

  it('shares with nobody after switching back to "Only me"', () => {
    const picked = { ...form, audience: 'SOME' as const, sharedWithIds: ['m'] };
    expect(toDocumentInput(picked).sharedWithIds).toEqual(['m']);
    expect(toDocumentInput({ ...picked, audience: 'ME' })).toMatchObject({
      sharedWithAll: false,
      sharedWithIds: [],
    });
  });

  it('opens with who it is shared with now', () => {
    expect(documentFormFrom(doc).audience).toBe('ME');
    expect(documentFormFrom({ ...doc, sharedWith: [maya] })).toMatchObject({
      audience: 'SOME',
      sharedWithIds: ['m'],
    });
    expect(documentFormFrom({ ...doc, sharedWithAll: true }).audience).toBe('ALL');
  });

  it('says what stops it from being saved', () => {
    expect(documentProblem(form, 0)).toBe('empty');
    expect(documentProblem({ ...form, notes: 'only a note' }, 0)).toBe('empty');
    expect(documentProblem(form, 1)).toBeNull();
    const named = { ...form, issuer: 'Example' };
    expect(documentProblem(named, 0)).toBeNull();
    expect(
      documentProblem({ ...named, validFrom: '2027-03-09', validUntil: '2027-03-01' }, 0),
    ).toBe('dates');
    expect(documentProblem({ ...named, audience: 'SOME' }, 0)).toBe('people');
  });

  it('words the dates and who sees it', () => {
    expect(validityText({})).toBeNull();
    expect(validityText({ validUntil: '2027-03-09' })).toBe('Until Mar 9, 2027');
    expect(validityText({ validFrom: '2027-03-01' })).toBe('From Mar 1, 2027');
    expect(validityText({ validFrom: '2027-03-01', validUntil: '2028-02-29' })).toBe(
      'Mar 1, 2027 – Feb 29, 2028',
    );
    expect(audienceText(doc)).toBe('Only you');
    expect(audienceText({ ...doc, sharedWith: [maya] })).toBe('You and 1 other');
    expect(audienceText({ ...doc, sharedWithAll: true })).toBe('Everyone on the trip');
    expect(audienceText({ ...doc, isMine: false, owner: maya })).toBe('Shared by Maya');
  });

  it('makes a number to call', () => {
    expect(telHref('+1 (202) 555-0143')).toBe('tel:+12025550143');
    expect(telHref('*2407')).toBe('tel:*2407');
    expect(telHref('ask the agent')).toBeNull();
    expect(telHref(null)).toBeNull();
  });
});
