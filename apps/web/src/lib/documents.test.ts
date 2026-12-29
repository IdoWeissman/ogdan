import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { describe, expect, it, vi } from 'vitest';
import {
  acceptFiles,
  deleteQuestion,
  audienceText,
  changeType,
  documentFormFrom,
  documentName,
  documentProblem,
  changedInput,
  documentWarning,
  endsSoonAfter,
  firstDocuments,
  formState,
  foldedWarning,
  answered,
  changedElsewhere,
  checkElsewhere,
  FileRefused,
  isolateNumbers,
  listName,
  looksDamaged,
  nextStep,
  onTopOf,
  removeSent,
  uploadId,
  DocumentGone,
  isGone,
  somethingTyped,
  copyOf,
  fromOtherTrips,
  fieldMark,
  fillFromFile,
  fillIn,
  fillSummary,
  insuranceForOverview,
  insuranceToday,
  newDocument,
  saveDocument,
  savedText,
  setAsideLines,
  lacksCountryCode,
  phoneToCall,
  toDocumentInput,
  validityText,
  validityWarning,
  type DocumentFormState,
  type DocumentReading,
  type Fill,
} from './documents';

const form = { ...newDocument(), type: 'INSURANCE' as const };
const doc = {
  type: 'INSURANCE' as const,
  isMine: true,
  sharedWithAll: false,
  sharedWith: [] as { id: string; name: string }[],
  owner: { id: 'Ido', name: 'Ido' },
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

  it('asks what it is first, and for a name when it is none of the types', () => {
    expect(documentProblem({ ...newDocument(), issuer: 'Example' }, 1)).toBe('type');
    const other = { ...form, type: 'OTHER' as const, number: '1' };
    expect(documentProblem(other, 0)).toBe('title');
    expect(documentProblem({ ...other, title: 'Student card' }, 0)).toBeNull();
    expect(documentName({ type: 'OTHER', title: 'Student card' })).toBe('Student card');
    expect(documentName({ type: 'PASSPORT', title: 'Maya' })).toBe('Passport or ID · Maya');
    expect(documentName({ type: 'VISA' })).toBe('Visa or entry permit');
  });

  it('keeps the name of any type', () => {
    expect(toDocumentInput({ ...form, type: 'VISA', title: ' Maya ' }).title).toBe('Maya');
  });

  it('never files an insurer as a country, and gives it back with its type', () => {
    const typed = { ...form, issuer: 'Example Cover', number: 'P-1', notes: 'Keep' };
    const passport = changeType(typed, 'PASSPORT', {});
    expect(passport.form).toMatchObject({
      type: 'PASSPORT',
      issuer: '',
      number: '',
      notes: 'Keep',
    });
    const line =
      'Not saved with this type: Insurer, Policy number. Choose Travel insurance again to bring it back.';
    expect(setAsideLines('PASSPORT', passport.aside)).toEqual([line]);
    // Still said after another change: Save leaves them out all the same.
    const visa = changeType(passport.form, 'VISA', passport.aside);
    expect(setAsideLines('VISA', visa.aside)).toEqual([line]);
    const back = changeType(visa.form, 'INSURANCE', visa.aside);
    expect(back.form).toMatchObject({ issuer: 'Example Cover', number: 'P-1' });
    expect(setAsideLines('INSURANCE', back.aside)).toEqual([]);
  });

  it('keeps the issuing country between a passport and a licence, and nothing else', () => {
    const passport = { ...form, type: 'PASSPORT' as const, issuer: 'Exampleland', number: 'X1' };
    expect(changeType(passport, 'DRIVING_LICENCE', {}).form).toMatchObject({
      issuer: 'Exampleland',
      number: '',
    });
    // Both say "Document number", but it isn't the same document.
    expect(changeType(passport, 'HEALTH', {}).form.number).toBe('');
    expect(changeType(newDocument(), 'PASSPORT', {}).aside).toEqual({});
  });

  it('warns when its dates end before the trip does', () => {
    const trip = { startDate: '2027-03-01', endDate: '2027-03-09T00:00:00.000Z' };
    const on = (validUntil: string | null, today = '2027-03-05') =>
      validityWarning({ validUntil }, trip, today);
    expect(on('2027-03-04')).toBe('Expired Mar 4, 2027');
    expect(on('2027-03-05')).toBe('Ends Mar 5, 2027, before the trip does');
    expect(on('2027-03-08T00:00:00.000Z')).toBe('Ends Mar 8, 2027, before the trip does');
    expect(on('2027-03-09')).toBeNull();
    expect(on(null)).toBeNull();
    expect(on('')).toBeNull();
    // Over: only what didn't last the trip still says so.
    expect(on('2027-03-09', '2027-04-01')).toBeNull();
    expect(on('2027-03-04', '2027-04-01')).toBe('Expired Mar 4, 2027');
  });

  const dates = { startDate: '2027-03-01', endDate: '2027-03-09' };

  it('warns when it starts after the trip does, until it has started', () => {
    const on = (validFrom: string, today: string) =>
      validityWarning({ validFrom, validUntil: '2027-04-01' }, dates, today);
    expect(on('2027-03-03', '2027-02-01')).toBe('Starts Mar 3, 2027, after the trip does');
    expect(on('2027-03-03', '2027-03-02')).toBe('Starts Mar 3, 2027, after the trip does');
    expect(on('2027-03-03', '2027-03-03')).toBeNull();
    expect(on('2027-03-01', '2027-02-01')).toBeNull();
    expect(on('2027-03-20', '2027-03-12')).toBeNull();
    const middle = { validFrom: '2027-03-03', validUntil: '2027-03-05' };
    expect(validityWarning(middle, dates, '2027-02-01')).toBe(
      'Only valid Mar 3, 2027 – Mar 5, 2027, not the whole trip',
    );
  });

  it('counts policies in a row together', () => {
    const own = (validFrom: string | null, validUntil: string | null) => ({
      ...doc,
      validFrom,
      validUntil,
    });
    const first = own('2027-02-20', '2027-03-04');
    const next = own('2027-03-05', '2027-03-12');
    const on = (d: typeof first, list: (typeof first)[], today = '2027-02-01') =>
      documentWarning(d, list, dates, today);
    expect(on(first, [next, first])).toBeNull();
    expect(on(next, [first, next])).toBeNull();
    expect(on(first, [first, next], '2027-03-06')).toBeNull();
    expect(foldedWarning([first, next], dates, '2027-02-01')).toBeNull();
    expect(insuranceForOverview([first, next], dates, '2027-02-01')).toBeNull();
    expect(insuranceForOverview([first, next], dates, '2027-03-02')?.warnings).toEqual([]);
    // A day between them, or only one of them, is a gap.
    const later = own('2027-03-06', null);
    expect(on(first, [first, later])).toBe('Ends Mar 4, 2027, before the trip does');
    expect(on(later, [first, later])).toBe('Starts Mar 6, 2027, after the trip does');
    expect(on(first, [first])).not.toBeNull();
    // Someone else's may not cover the viewer, and one that ended before the trip doesn't count.
    expect(on(first, [first, { ...next, isMine: false }])).not.toBeNull();
    const old = own(null, '2027-01-01');
    expect(on(old, [old, own(null, null)])).toBe('Expired Jan 1, 2027');
    // Another kind of document has no such company.
    expect(on({ ...first, type: 'VISA' as never }, [first, next])).not.toBeNull();
  });

  it('says on the Overview when the insurance does not cover the viewer', () => {
    const own = {
      ...doc,
      phone: '+1 202 555 0143',
      validFrom: '2027-02-20',
      validUntil: '2027-03-05',
    };
    const mayas = {
      ...doc,
      phone: null,
      isMine: false,
      validUntil: '2027-03-30',
      owner: { id: 'Maya', name: 'Maya' },
    };
    const on = (list: (typeof own | typeof mayas)[], today: string) =>
      insuranceForOverview(list, dates, today);
    const ends = 'Ends Mar 5, 2027, before the trip does';
    // Before the trip: only a gap, unless another of the viewer's own covers it all.
    expect(on([own], '2027-02-01')).toEqual({ document: own, warnings: [ends], tel: null });
    expect(on([own, mayas], '2027-02-01')?.document).toBe(own);
    expect(on([own, { ...mayas, isMine: true }], '2027-02-01')).toBeNull();
    expect(on([{ ...own, validUntil: '2027-03-09' }], '2027-02-01')).toBeNull();
    // During it: the one to call today, then the viewer's own that ended.
    expect(on([own], '2027-03-05')).toEqual({
      document: own,
      warnings: [ends],
      tel: phoneToCall(own.phone),
    });
    expect(on([own], '2027-03-06')).toEqual({
      document: own,
      warnings: ['Expired Mar 5, 2027'],
      tel: null,
    });
    expect(on([own, mayas], '2027-03-06')?.document).toBe(mayas);
    expect(on([{ ...mayas, validUntil: '2027-03-05' }], '2027-03-06')).toBeNull();
    expect(on([own], '2027-03-10')).toBeNull();
    expect(on([], '2027-03-05')).toBeNull();
  });

  it('notes a passport that ends within six months of the trip', () => {
    const on = (validUntil: string, type: 'PASSPORT' | 'VISA' = 'PASSPORT', today = '2027-02-01') =>
      endsSoonAfter({ type, validUntil }, dates, today);
    expect(on('2027-03-09')).toBe(true);
    expect(on('2027-09-08')).toBe(true);
    expect(on('2027-09-09')).toBe(false);
    expect(on('2027-03-08')).toBe(false); // the warning says it
    expect(on('2027-04-01', 'VISA')).toBe(false);
    expect(on('2027-04-01', 'PASSPORT', '2027-03-10')).toBe(false);
    const august = { startDate: '2027-08-20', endDate: '2027-08-31' };
    const passport = { type: 'PASSPORT' as const, validUntil: '2028-02-29' };
    expect(endsSoonAfter(passport, august, '2027-08-01')).toBe(false);
  });

  it('says which document the folded list warns about, and whose it is', () => {
    const short = { ...doc, validUntil: '2027-03-08' };
    const mayas = { ...short, isMine: false, owner: { id: 'Maya', name: 'Maya' } };
    const why = 'Ends Mar 8, 2027, before the trip does';
    expect(foldedWarning([doc], dates, '2027-02-01')).toBeNull();
    expect(foldedWarning([doc, short], dates, '2027-02-01')).toEqual(['Travel insurance', why]);
    expect(foldedWarning([doc, mayas], dates, '2027-02-01')).toEqual([
      'Travel insurance',
      'Shared by Maya',
      why,
    ]);
    expect(foldedWarning([short, mayas], dates, '2027-02-01')).toEqual([
      '2 don’t cover the whole trip',
    ]);
  });

  it('starts a long list with the ones that warn, and never hides just one', () => {
    const list = (n: number, warned: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: String(i),
        type: 'VISA' as const,
        isMine: true,
        validUntil: i >= warned && warned >= 0 ? '2027-03-08' : null,
      }));
    const first = (n: number, warned = -1) => [
      ...firstDocuments(list(n, warned), dates, '2027-02-01'),
    ];
    expect(first(5)).toHaveLength(5);
    expect(first(6)).toEqual(['0', '1', '2', '3']);
    expect(first(6, 5)).toEqual(['5', '0', '1', '2']);
    expect(first(8, 3)).toEqual(['3', '4', '5', '6', '7']);
  });

  it('offers the insurance that is valid today, your own first', () => {
    const own = { ...doc, phone: null, validFrom: null, validUntil: null };
    const callable = { ...own, phone: '+1 202 555 0143' };
    const shared = { ...callable, isMine: false };
    const today = '2027-03-05';
    expect(insuranceToday([shared, own, callable], today)).toBe(callable);
    expect(insuranceToday([shared, own], today)).toBe(own);
    expect(insuranceToday([{ ...own, validUntil: '2027-03-04' }, shared], today)).toBe(shared);
    expect(insuranceToday([{ ...own, validFrom: '2027-03-06' }], today)).toBeNull();
    expect(insuranceToday([{ ...own, type: 'PASSPORT' as const }], today)).toBeNull();
  });

  it('says who can see it now, when that changed', () => {
    const people = [maya, { id: 'n', name: 'Noa' }];
    const me = { audience: 'ME' as const, sharedWithIds: [] };
    const all = { audience: 'ALL' as const, sharedWithIds: [] };
    const some = { audience: 'SOME' as const, sharedWithIds: ['m', 'n'] };
    expect(savedText(undefined, me, people)).toBe('Added. Only you can see it.');
    expect(savedText(undefined, all, people)).toBe('Added. Everyone on the trip can see it.');
    expect(savedText(doc, me, people)).toBe('Saved');
    expect(savedText(doc, all, people)).toBe('Saved. Everyone on the trip can see it now.');
    expect(savedText(doc, some, people)).toBe('Saved. It’s now shared with Maya, Noa.');
    expect(savedText({ ...doc, sharedWith: [maya] }, some, people)).toContain('Maya, Noa');
    expect(savedText({ ...doc, sharedWith: people }, some, people)).toBe('Saved');
    expect(savedText({ ...doc, sharedWithAll: true }, me, people)).toBe(
      'Saved. Only you can see it now.',
    );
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
    const call = (phone: string | null) => phoneToCall(phone)?.href ?? null;
    expect(call('+1 (202) 555-0143')).toBe('tel:+12025550143');
    expect(call('*2407')).toBe('tel:*2407');
    expect(call('ask the agent')).toBeNull();
    expect(call('+1 202 555 0143 / +1 202 555 0144')).toBe('tel:+12025550143');
    expect(call('+1 202 555 0143 ext. 5')).toBe('tel:+12025550143');
    expect(call('24/7: 03-555-0143')).toBe('tel:035550143');
    expect(call('call 112')).toBe('tel:112');
    expect(call('+1 800 FLOWERS')).toBeNull();
    expect(call(null)).toBeNull();
    // Neither opening hours nor a second number beside it are dialled with it.
    for (const text of ['(24h)', '24/7', '24h', '(2)', '*2407', '+44 20 7946 0958', '(nights)'])
      expect(phoneToCall(`+1 202 555 0143 ${text}`)).toEqual({
        number: '+1 202 555 0143',
        href: 'tel:+12025550143',
      });
    // Called from abroad: the one with a country code, wherever it is.
    expect(call('03-555-0143 / +44 20 7946 0999')).toBe('tel:+442079460999');
    expect(call('*2407, 00972 3 555 0143')).toBe('tel:0097235550143');
    expect(call('03-555-0143 (08:00-17:00)')).toBe('tel:035550143');
    expect(call('03-555-0143 ext 001')).toBe('tel:035550143');
    expect(call('03-555-0143 (+972)')).toBe('tel:035550143');
    expect(call('03-555-0143, fax +44 20 7946 0999')).toBe('tel:035550143');
    expect(call('Fax: +44 20 7946 0999, +44 20 7946 0958')).toBe('tel:+442079460958');
    expect(call('פקס 03-555-0143')).toBe('tel:035550143');
    expect(call('112 911')).toBe('tel:112');
    expect(call('+44 (0)20 7946 0958')).toBe('tel:+442079460958');
    expect(call('(+972) 3-555-0143')).toBe('tel:+97235550143');
    expect(call('*31#0501234567')).toBe('tel:*31%230501234567');
    expect(phoneToCall('(nights 03-555-0143)')?.number).toBe('03-555-0143');
    // Call shows the number it dials, not the text around it.
    expect(phoneToCall('+1 202 555 0143 / +1 202 555 0144')?.number).toBe('+1 202 555 0143');
    expect(phoneToCall('24/7: 03-555-0143 (nights)')?.number).toBe('03-555-0143');
    expect(phoneToCall('+1 (202) 555-0143')?.number).toBe('+1 (202) 555-0143');
  });

  it("doesn't take words for a phone, and asks for a missing country code", () => {
    const withPhone = (phone: string) => documentProblem({ ...form, phone }, 0);
    expect(withPhone('call my agent Dana')).toBe('phone');
    expect(withPhone('+1 202 555 0143')).toBeNull();
    expect(lacksCountryCode('03-555-0143')).toBe(true);
    for (const fine of ['', '+1 202 555 0143', '00351 21 555 0143', '*2407', '112'])
      expect(lacksCountryCode(fine)).toBe(false);
  });
});

it('refuses files Ogdan cannot store as they are picked', () => {
  const file = (name: string, type = '', size = 10) => ({ name, type, size });
  const good = [
    file('a.PDF'),
    file('mail.msg', 'application/octet-stream'),
    file('scan'),
    file('p.jfif', 'image/jpeg'),
    file('Policy no.4521'),
    file('Scan 2026.12.28', 'application/octet-stream'),
    file('photo', 'image/jpg'),
  ];
  const { accepted, refused } = acceptFiles(
    [
      ...good,
      file('note.txt', 'text/plain'),
      file('run.exe'),
      file('big.pdf', '', 16 * 1024 * 1024),
    ],
    (f) => f.type,
  );
  expect(accepted).toEqual(good);
  expect(refused).toEqual([
    { name: 'note.txt', why: expect.stringMatching(/^Only PDF/) },
    { name: 'run.exe', why: expect.stringMatching(/^Only PDF/) },
    { name: 'big.pdf', why: 'Files can be up to 15 MB.' },
  ]);
});

it('says which document is deleted, and how much goes with it', () => {
  const passport = { ...doc, type: 'PASSPORT' as const, title: 'Maya', issuer: 'Portugal' };
  expect(deleteQuestion({ ...passport, files: [] })).toEqual({
    title: 'Delete Passport or ID · Maya?',
    body: 'Portugal\nIts details are deleted. This can’t be undone.',
  });
  expect(deleteQuestion({ ...passport, title: null, number: 'X1', files: [] })).toMatchObject({
    title: 'Delete Passport or ID?',
    body: 'Portugal, X1\nIts details are deleted. This can’t be undone.',
  });
  expect(deleteQuestion({ ...passport, sharedWithAll: true, files: [1, 2] }).body).toBe(
    'Portugal\nIts details and 2 files are deleted. This can’t be undone. The people you shared it with lose it too.',
  );
});

describe('saving a private document', () => {
  const setup = (
    fail: Record<string, Error> = {},
    { from = newDocument(), now = {} }: { from?: DocumentFormState; now?: object } = {},
  ) => {
    const log: string[] = [];
    const sent: unknown[] = [];
    const stop = new AbortController();
    const step = async (name: string) => {
      log.push(name);
      if (fail[name]) throw fail[name];
    };
    const save = (id: string | null, stored = false) =>
      saveDocument({
        id,
        stored,
        form: { ...form, audience: 'ALL' },
        removed: ['old'],
        added: [{ name: 'a.pdf' }, { name: 'b.pdf' }],
        from,
        create: async () => {
          await step('create');
          return { id: 'new', sharedWithAll: true, sharedWith: [] };
        },
        update: async (docId, input) => {
          await step(`update ${docId}`);
          sent.push(input);
          return { id: docId, sharedWithAll: true, sharedWith: [], ...now };
        },
        deleteFile: (fileId) => step(`delete ${fileId}`),
        upload: async (docId, file) => {
          await step(`upload ${file.name}`);
          return `${docId}/${file.name}`;
        },
        onRemoved: (fileId) => log.push(`removed ${fileId}`),
        onSaved: (docId) => log.push(`saved ${docId}`),
        onUploaded: (_file, fileId) => log.push(`uploaded ${fileId}`),
        messageFrom: (err) => (err as Error).message,
        stop: stop.signal,
        onLate: () => log.push('late'),
        onRefused: (file) => log.push(`refused ${file.name}`),
      });
    return { log, sent, save, stop };
  };

  it('deletes removed files before the document can be shared', async () => {
    const { log, save } = setup();
    await save('d');
    expect(log.slice(0, 4)).toEqual(['delete old', 'removed old', 'update d', 'saved d']);
  });

  it('never shares when a removed file could not be deleted', async () => {
    const { log, save } = setup({ 'delete old': new Error('offline') });
    await expect(save('d')).rejects.toThrow('offline');
    expect(log).toEqual(['delete old']);
  });

  it('carries on when the file was already gone', async () => {
    const gone = new CombinedGraphQLErrors({
      errors: [{ message: 'Document not found', extensions: { code: 'NOT_FOUND' } }],
    });
    const { log, save } = setup({ 'delete old': gone });
    await save('d');
    expect(log).toContain('removed old');
    expect(log).toContain('update d');
  });

  it('names the file that failed and keeps what was saved', async () => {
    const { log, save } = setup({ 'upload b.pdf': new Error('too big') });
    await expect(save(null)).rejects.toThrow(/b\.pdf.*too big/);
    expect(log).toContain('saved new');
    expect(log).toContain('uploaded new/a.pdf');
  });

  it('lets a file that hangs be stopped, and drops one the server refuses', async () => {
    const { save, stop } = setup({ 'upload b.pdf': new Error('never asked') });
    stop.abort();
    await expect(save(null)).rejects.toThrow(/a\.pdf.*You stopped it/);
    const refusing = setup({ 'upload a.pdf': new FileRefused('Damaged.') });
    await expect(refusing.save(null)).rejects.toThrow(/Damaged/);
    expect(refusing.log).toContain('refused a.pdf');
  });

  it('sends only the files when the details are stored, and still says who sees them', async () => {
    const { log, save } = setup({ 'upload a.pdf': new Error('offline') });
    await expect(save('d', true)).rejects.toThrow(
      'offline Everyone on the trip can already see the details.',
    );
    expect(log).not.toContain('update d');
  });

  it('sends only what changed, and says who sees it now', async () => {
    const from = { ...form, issuer: 'Old', audience: 'ALL' as const };
    const { sent, save } = setup({}, { from, now: { sharedWithAll: false } });
    // The form says everyone; meanwhile another device made it private.
    expect(await save('d')).toEqual({ audience: 'ME', sharedWithIds: [] });
    expect(sent).toEqual([{ issuer: null }]);
    const shared = { ...form, audience: 'SOME' as const, sharedWithIds: ['a', 'b'] };
    expect(changedInput({ ...shared, sharedWithIds: ['b', 'a'] }, shared)).toEqual({});
    expect(changedInput({ ...shared, type: 'VISA' }, shared)).toEqual({ type: 'VISA' });
    expect(changedInput({ ...shared, audience: 'ME' }, shared)).toEqual({
      sharedWithAll: false,
      sharedWithIds: [],
    });
  });

  it('closes without asking once only a failed file is left', () => {
    const left = { stored: true, typed: false, removed: 0, added: 1, failed: true };
    expect(formState(left)).toEqual({ closes: true, retry: true, dirty: false });
    // A file picked since, or a file to delete, isn't stored.
    expect(formState({ ...left, failed: false })).toMatchObject({ retry: false, dirty: true });
    expect(formState({ ...left, removed: 1 })).toMatchObject({ closes: false, dirty: true });
    expect(formState({ ...left, typed: true })).toMatchObject({ closes: false, dirty: true });
    expect(formState({ ...left, stored: false })).toMatchObject({ closes: false, dirty: true });
  });
});

describe('using one from another trip', () => {
  const at = { id: 'here', startDate: '2027-03-01', endDate: '2027-03-09' };
  const paper = (id: string, trip: string, more: object = {}) => ({
    ...doc,
    id,
    type: 'PASSPORT' as const,
    issuer: 'Portugal',
    number: 'X1',
    title: null,
    validFrom: null,
    validUntil: null,
    trip: { id: trip, name: trip },
    ...more,
  });
  const offered = (...docs: ReturnType<typeof paper>[]) =>
    fromOtherTrips(docs, at).map((d) => d.id);

  it('offers each paper once, never one that is here or ends before the trip', () => {
    expect(offered(paper('a', 'Rome'), paper('b', 'Paris'))).toEqual(['a']);
    expect(offered(paper('a', 'Rome'), paper('b', 'here'))).toEqual([]);
    expect(offered(paper('a', 'Rome', { number: 'X2' }), paper('b', 'here'))).toEqual(['a']);
    expect(offered(paper('a', 'Rome', { validUntil: '2027-02-28' }))).toEqual([]);
    expect(offered(paper('a', 'Rome', { validUntil: '2027-03-02' }))).toEqual(['a']);
  });

  it('copies the details and nobody it was shared with', () => {
    const shared = paper('a', 'Rome', {
      sharedWithAll: true,
      sharedWith: [{ id: 'u2', name: 'M' }],
    });
    expect(copyOf(shared)).toMatchObject({
      type: 'PASSPORT',
      number: 'X1',
      audience: 'ME',
      sharedWithIds: [],
    });
  });
});

describe('waiting for an answer', () => {
  it('gives up when none comes, so the form can be used again', async () => {
    vi.useFakeTimers();
    const waiting = expect(answered(new Promise(() => undefined))).rejects.toThrow(
      /^Ogdan didn’t answer/,
    );
    await vi.runAllTimersAsync();
    await waiting;
    vi.useRealTimers();
    await expect(answered(Promise.resolve(1))).resolves.toBe(1);
  });

  it('hears about an answer that comes after giving up', async () => {
    vi.useFakeTimers();
    const onLate = vi.fn();
    let answer = () => undefined as void;
    const work = new Promise<void>((resolve) => (answer = resolve));
    const waiting = expect(answered(work, onLate)).rejects.toThrow();
    await vi.runAllTimersAsync();
    await waiting;
    vi.useRealTimers();
    expect(onLate).not.toHaveBeenCalled();
    answer();
    await work;
    await Promise.resolve();
    expect(onLate).toHaveBeenCalledOnce();
  });

  it('takes a document deleted meanwhile, by its answer or its files’, as gone', () => {
    expect(isGone(new DocumentGone())).toBe(true);
    expect(isGone(new Error('offline'))).toBe(false);
  });
});

it('counts anything but the type of a new document as typed', () => {
  const empty = newDocument();
  expect(somethingTyped(empty, empty, {})).toBe(false);
  expect(somethingTyped({ ...empty, type: 'VISA' }, empty, {})).toBe(false);
  expect(somethingTyped({ ...empty, type: 'VISA', number: '1' }, empty, {})).toBe(true);
  expect(somethingTyped({ ...form, type: 'VISA' }, form, {})).toBe(true);
  // Typed as an insurance, before choosing a passport.
  const aside = { INSURANCE: { issuer: '', number: '42', phone: '' } };
  expect(somethingTyped({ ...empty, type: 'PASSPORT' }, empty, aside)).toBe(true);
});

describe('changed on another device while the form was open', () => {
  const from = { ...form, number: 'OLD', phone: '112' };
  const stored = {
    ...doc,
    type: from.type,
    title: from.title,
    issuer: from.issuer,
    notes: from.notes,
    validFrom: from.validFrom,
    validUntil: from.validUntil,
    phone: '911',
    sharedWithAll: true,
    sharedWith: [],
  };

  it('names only the fields both changed', () => {
    const mine = { ...from, number: 'MINE' };
    expect(changedElsewhere(mine, from, { ...stored, number: 'OLD' })).toEqual([]);
    expect(changedElsewhere(mine, from, { ...stored, number: 'THEIRS' })).toEqual([
      'Policy number',
    ]);
    expect(changedElsewhere(mine, from, { ...stored, number: 'MINE' })).toEqual([]);
  });

  it('keeps what was typed here over what is stored now', () => {
    const latest = { ...from, number: 'THEIRS', phone: '911', audience: 'ME' as const };
    expect(onTopOf({ ...from, number: 'MINE' }, from, latest)).toEqual({
      ...latest,
      number: 'MINE',
    });
  });

  const look = (
    form: Partial<typeof from>,
    now: Partial<typeof stored & { number: string }>,
    sent: typeof from | null = null,
    opened = from,
  ) =>
    checkElsewhere({
      form: { ...opened, ...form, type: 'INSURANCE' },
      from: opened,
      sent,
      fetchStored: () => Promise.resolve({ ...stored, phone: from.phone, ...now }),
    });

  it('never shares again what was made private meanwhile, whoever was picked and dropped here', async () => {
    const all = { ...from, audience: 'ALL' as const };
    const mine = { number: 'MINE', sharedWithIds: ['maya'] };
    const now = await look(mine, { number: 'THEIRS', sharedWithAll: false }, null, all);
    expect(now!.fields).toEqual(['Policy number']);
    expect(changedInput({ ...now!.form, type: 'INSURANCE' }, now!.from)).toEqual({
      number: 'MINE',
    });
  });

  it('takes what only the other device changed, also when nothing clashes', async () => {
    const now = await look({ number: 'MINE' }, { number: from.number, validUntil: '2027-01-05' });
    expect(now!.fields).toEqual([]);
    expect(now!.form).toMatchObject({ number: 'MINE', validUntil: '2027-01-05' });
  });

  it('knows its own save whose answer was lost from a change made elsewhere', async () => {
    const sent = { ...from, number: 'SENT' };
    const back = await look({}, { number: 'SENT' }, sent);
    expect(back!.fields).toEqual([]);
    expect(changedInput({ ...back!.form, type: 'INSURANCE' }, back!.from)).toEqual({
      number: from.number,
    });
  });
});

it('says which days a policy leaves out, and what to do', () => {
  const at = { startDate: '2027-03-01', endDate: '2027-03-09' };
  const policy = (validFrom: string | null, validUntil: string | null) => ({
    type: 'INSURANCE' as const,
    isMine: true,
    validFrom,
    validUntil,
  });
  const short = policy('2027-02-01', '2027-03-08');
  const say = (d: typeof short, all = [d]) => nextStep(d, all, at, '2027-02-20');
  expect(say(short)).toMatch(/^This day isn’t covered: Mar 9, 2027\./);
  expect(say(policy('2027-03-03', '2027-03-07'))).toMatch(
    /^These days aren’t covered: Mar 1, 2027 – Mar 2, 2027, Mar 8, 2027 – Mar 9, 2027\./,
  );
  expect(say(short, [short, policy('2027-03-09', '2027-03-20')])).toBeNull();
  expect(nextStep({ ...short, isMine: false }, [short], at, '2027-02-20')).toBeNull();
});

it('tells two policies apart by their insurer', () => {
  const one = { type: 'INSURANCE' as const, title: null, issuer: 'Example Cover' };
  const two = { ...one, issuer: 'Other Cover' };
  expect(listName(one, [one])).toEqual({ name: 'Travel insurance', hasIssuer: false });
  expect(listName(one, [one, two])).toEqual({
    name: 'Travel insurance · Example Cover',
    hasIssuer: true,
  });
});

it('keeps each number of a phone text left to right', () => {
  expect(isolateNumbers('טלפון: +972 3-555-0101 או 112')).toBe(
    'טלפון: \u2066+972 3-555-0101\u2069 או \u2066112\u2069',
  );
});

it('finds a damaged file as it is picked', async () => {
  const file = (name: string, start: string) => new File([start], name);
  expect(await looksDamaged(file('a.pdf', 'hello'))).toBe(true);
  expect(await looksDamaged(file('a.pdf', '%PDF-1.7'))).toBe(false);
  expect(await looksDamaged(file('mail.eml', 'hello'))).toBe(false);
});

it('attaches the same file once', () => {
  const file = { name: 'a.pdf', size: 5 };
  const of = (files: (typeof file)[], already: (typeof file)[] = []) =>
    acceptFiles(files, () => 'application/pdf', already);
  expect(of([file, file])).toEqual({
    accepted: [file],
    refused: [{ name: 'a.pdf', why: 'It’s already attached.' }],
  });
  expect(of([file], [file]).accepted).toEqual([]);
  expect(of([{ ...file, size: 6 }], [file]).accepted).toHaveLength(1);
});

describe('filling in from a file', () => {
  const read: DocumentReading = {
    issuer: 'Example Cover',
    number: 'ETC-1',
    phone: null,
    validFrom: '2027-03-01',
    validUntil: null,
    toCheck: ['issuer', 'validFrom'],
    canAskAi: true,
    tooLargeForAi: false,
  };

  it('fills only what is empty and says what to check and what is missing', () => {
    const r = fillIn({ ...form, issuer: 'My insurer' }, read);
    expect(r.form).toMatchObject({
      issuer: 'My insurer',
      number: 'ETC-1',
      validFrom: '2027-03-01',
    });
    expect(fillSummary(r)).toEqual([
      'Filled in: Policy number, Valid from. Check it against the file.',
      'Not sure about: Valid from.',
      'Couldn’t find: Emergency phone, Valid until.',
    ]);
  });

  it('says so when everything was already there', () => {
    const full = { ...form, issuer: 'a', number: 'b', phone: 'c', validFrom: 'd', validUntil: 'e' };
    expect(fillSummary(fillIn(full, read))).toEqual([
      'Nothing to add. What you typed stays as it is.',
    ]);
  });

  const run = async (extra: Partial<Parameters<typeof fillFromFile<string>>[0]> = {}) => {
    const fills: Fill<string>[] = [];
    const forms: unknown[] = [];
    await fillFromFile<string>({
      row: 'file-1',
      name: 'policy.pdf',
      values: {},
      marks: {},
      ai: false,
      read: () => Promise.resolve(read),
      current: () => form,
      wanted: () => true,
      onForm: (f) => forms.push(f),
      onFill: (f) => fills.push(f),
      messageFrom: (err) => (err as Error).message,
      ...extra,
    });
    return { fills, forms };
  };

  it('offers the AI only while something is missing and it wasn’t just asked', async () => {
    expect((await run()).fills.at(-1)).toMatchObject({ status: 'done', offerAi: true });
    expect((await run({ ai: true })).fills.at(-1)?.offerAi).toBe(false);
    const off = () => Promise.resolve({ ...read, canAskAi: false });
    expect((await run({ read: off })).fills.at(-1)?.offerAi).toBe(false);
  });

  it('lets the AI correct what Ogdan filled in, never what was typed', async () => {
    const answer = { ...read, issuer: 'Other', number: 'ETC-2' };
    const { forms } = await run({
      ai: true,
      current: () => ({ ...form, issuer: 'Typed', number: 'ETC-1' }),
      values: { issuer: 'Example Cover', number: 'ETC-1' },
      read: () => Promise.resolve(answer),
    });
    expect(forms[0]).toMatchObject({ issuer: 'Typed', number: 'ETC-2' });
  });

  it('marks what the file filled in, isn’t sure about and doesn’t have, until it is changed', async () => {
    const { fills, forms } = await run({ current: () => ({ ...form, issuer: 'Typed' }) });
    const fill = fills.at(-1)!;
    const filled = forms[0] as typeof form;
    expect(fieldMark(fill.marks, filled, 'number')).toBe('read');
    expect(fieldMark(fill.marks, filled, 'validFrom')).toBe('check');
    expect(fieldMark(fill.marks, filled, 'phone')).toBe('missing');
    expect(fieldMark(fill.marks, filled, 'issuer')).toBeNull();
    expect(fieldMark(fill.marks, { ...filled, number: 'Mine' }, 'number')).toBeNull();
    expect(fieldMark(fill.marks, { ...filled, phone: '+44 20' }, 'phone')).toBeNull();

    // Another file, or the AI, leaves the earlier marks.
    const more = () =>
      Promise.resolve({ ...read, number: null, validFrom: null, phone: '+44 20', toCheck: [] });
    const next = await run({ current: () => filled, marks: fill.marks, read: more });
    const after = next.forms[0] as typeof form;
    expect(fieldMark(next.fills.at(-1)!.marks, after, 'number')).toBe('read');
    expect(fieldMark(next.fills.at(-1)!.marks, after, 'phone')).toBe('read');
  });

  it('says when the file is too large for the AI', async () => {
    const large = () => Promise.resolve({ ...read, canAskAi: false, tooLargeForAi: true });
    expect((await run({ read: large })).fills.at(-1)?.lines.at(-1)).toBe(
      'The file is too large for AI to read.',
    );
  });

  it('drops the answer for a file removed meanwhile', async () => {
    const { fills, forms } = await run({ wanted: () => false });
    expect(fills.map((f) => f.status)).toEqual(['reading']);
    expect(forms).toEqual([]);
  });

  it('says why it failed and leaves the form alone', async () => {
    const { fills, forms } = await run({ read: () => Promise.reject(new Error('No connection')) });
    expect(fills.at(-1)).toMatchObject({ status: 'failed', lines: ['No connection'] });
    expect(forms).toEqual([]);
  });
});

it('deletes a removed file only when it was sent, and holds it for Save until that is done', async () => {
  const file = {};
  let held: string[] = [];
  const remove = (deleteFile: () => Promise<unknown>) =>
    removeSent(file, {
      deleteFile,
      hold: (id) => (held = [...held, id]),
      done: (id) => (held = held.filter((x) => x !== id)),
    });
  const works = vi.fn(() => Promise.resolve(true));
  await remove(works);
  expect(works).not.toHaveBeenCalled();
  const id = uploadId(file);
  const removing = remove(works);
  expect(held).toEqual([id]);
  await removing;
  expect(held).toEqual([]);
  await remove(() => Promise.reject(new Error('offline')));
  expect(held).toEqual([id]);
});
