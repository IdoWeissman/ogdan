/**
 * Private documents, end to end with several signed-in members of a trip: only the owner sees one
 * until they share it, and nothing the group reads ever holds it. Run with:
 *   pnpm --filter @ogdan/api test:integration
 */
import { randomUUID } from 'node:crypto';
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { buildChunks } from '../src/assistant/chunks.js';
import { hashPassword } from '../src/auth/passwords.js';
import { loadEnv } from '../src/config.js';
import { encryptStored } from '../src/documents/encryptStored.js';
import { checkDocumentsKey } from '../src/documents/keyCheck.js';
import { vaultFor } from '../src/documents/vault.js';
import { createDb, type Db } from '../src/db.js';
import { MemoryStorage } from '../src/storage.js';
import { makePdf } from './fixtures/makePdf.js';

const run = process.env.INTEGRATION === '1';
const PASSWORD = 'private-documents-password-1';
const NAMES = ['owner', 'editor', 'viewer', 'outsider'] as const;
type Name = (typeof NAMES)[number];
const email = (n: Name) => `private-documents-${n}@example.com`;
const POLICY = makePdf(['Policy number: ETC-2047-7781', 'Emergency: +1 202 555 0143']);
const PDF = Buffer.from('%PDF-1.4\nSECRET-DIAGNOSIS\n%%EOF');

describe.runIf(run)('Private documents', () => {
  let db: Db;
  let server: App;
  const storage = new MemoryStorage();
  const ids = {} as Record<Name, string>;
  const tokens = {} as Record<Name, string>;
  let tripId = '';

  const gql = async (as: Name, query: string, variables: Record<string, unknown> = {}) =>
    (
      await request(server.app)
        .post('/graphql')
        .set('Authorization', `Bearer ${tokens[as]}`)
        .send({ query, variables })
    ).body as { data?: any; errors?: { message: string }[] };

  const FIELDS = `id type title isMine issuer number phone validFrom validUntil notes sharedWithAll
    owner { id } sharedWith { id } files { id fileName mimeType url }`;
  const INPUT = {
    type: 'INSURANCE',
    issuer: ' Example Cover ',
    number: 'POL-778812',
    phone: '+1 202 555 0143',
    validFrom: '2027-03-01',
    validUntil: '2027-03-09',
    notes: 'Covers skiing',
  };
  const create = async (as: Name, extra: Record<string, unknown> = {}) => {
    const res = await gql(
      as,
      `mutation($t: ID!, $i: PrivateDocumentInput!) { createPrivateDocument(tripId: $t, input: $i) { ${FIELDS} } }`,
      { t: tripId, i: { ...INPUT, ...extra } },
    );
    expect(res.errors).toBeUndefined();
    return res.data.createPrivateDocument;
  };
  const update = (as: Name, id: string, extra: Record<string, unknown> = {}) =>
    gql(
      as,
      `mutation($id: ID!, $i: PrivateDocumentInput!) { updatePrivateDocument(id: $id, input: $i) { ${FIELDS} } }`,
      { id, i: { ...INPUT, sharedWithAll: false, sharedWithIds: [], ...extra } },
    );
  const list = async (as: Name) => {
    const res = await gql(
      as,
      `query($t: ID!) { trip(id: $t) { privateDocuments { ${FIELDS} } } }`,
      {
        t: tripId,
      },
    );
    return res.data?.trip?.privateDocuments ?? null;
  };
  const upload = (as: Name, id: string, body: Buffer = PDF, name = 'policy.pdf') =>
    request(server.app)
      .post(`/api/documents/${id}/files`)
      .set('Authorization', `Bearer ${tokens[as]}`)
      .attach('file', body, name);

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, storage, { mailer: null });
    const passwordHash = await hashPassword(PASSWORD);
    await db.user.deleteMany({ where: { email: { in: NAMES.map(email) } } });
    for (const n of NAMES) {
      ids[n] = (await db.user.create({ data: { email: email(n), name: n, passwordHash } })).id;
      tokens[n] = (
        await request(server.app)
          .post('/graphql')
          .send({
            query: 'mutation($i: SignInInput!) { createMobileSession(input: $i) { token } }',
            variables: { i: { email: email(n), password: PASSWORD } },
          })
      ).body.data.createMobileSession.token;
    }
  });

  beforeEach(async () => {
    if (tripId) await db.trip.deleteMany({ where: { id: tripId } });
    storage.files.clear();
    tripId = (
      await db.trip.create({
        data: {
          name: 'Private documents trip',
          destination: 'Oslo',
          startDate: new Date('2027-03-01'),
          endDate: new Date('2027-03-08'),
          members: {
            create: [
              { userId: ids.owner, role: 'OWNER' },
              { userId: ids.editor, role: 'EDITOR' },
              { userId: ids.viewer, role: 'VIEWER' },
            ],
          },
        },
      })
    ).id;
  });

  afterAll(async () => {
    await db.trip.deleteMany({ where: { id: tripId } });
    await db.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await server.stop();
    await db.$disconnect();
  });

  it('lets any member keep one that nobody else sees, the trip owner included', async () => {
    const doc = await create('viewer');
    expect(doc).toMatchObject({
      isMine: true,
      issuer: 'Example Cover',
      number: 'POL-778812',
      validFrom: '2027-03-01',
      validUntil: '2027-03-09',
      sharedWithAll: false,
      sharedWith: [],
      files: [],
    });
    expect(await list('viewer')).toHaveLength(1);
    expect(await list('owner')).toEqual([]);
    expect(await list('editor')).toEqual([]);
    expect(await list('outsider')).toBeNull();
  });

  it('shows it to the people it is shared with, and stops when sharing stops', async () => {
    const doc = await create('editor', { sharedWithIds: [ids.viewer] });
    expect(doc.sharedWith).toEqual([{ id: ids.viewer }]);
    const [seen] = await list('viewer');
    // Who else can see it is the owner's to know.
    expect(seen).toMatchObject({ id: doc.id, isMine: false, sharedWith: [] });
    expect(seen.owner.id).toBe(ids.editor);
    expect(await list('owner')).toEqual([]);

    await update('editor', doc.id, { sharedWithAll: true, sharedWithIds: [ids.viewer] });
    expect(await list('owner')).toHaveLength(1);
    expect(await db.privateDocumentShare.count({ where: { documentId: doc.id } })).toBe(0);

    await update('editor', doc.id);
    expect(await list('owner')).toEqual([]);
    expect(await list('viewer')).toEqual([]);
  });

  it('stores a file sent twice once, and says when one is damaged', async () => {
    const doc = await create('owner');
    const other = await create('owner');
    const id = randomUUID();
    const send = (documentId: string) => upload('owner', documentId).field('id', id);
    expect((await send(doc.id).expect(201)).body).toEqual({ id });
    expect((await send(doc.id).expect(201)).body).toEqual({ id });
    expect((await list('owner')).find((d: { id: string }) => d.id === doc.id).files).toHaveLength(
      1,
    );
    // The same id can't reach another document's file.
    await send(other.id).expect(500);
    const damaged = await upload('owner', doc.id, Buffer.from('not a PDF')).expect(415);
    expect(damaged.body.error).toMatch(/damaged/);
  });

  it('is new to the people it is shared with until they open it', async () => {
    const doc = await create('editor', { sharedWithIds: [ids.viewer] });
    const isNew = async (as: Name) =>
      (
        await gql(as, 'query($id: ID!) { trip(id: $id) { privateDocuments { id isNew } } }', {
          id: tripId,
        })
      ).data.trip.privateDocuments.find((d: { id: string }) => d.id === doc.id)?.isNew;
    const open = (as: Name) =>
      gql(as, 'mutation($id: ID!) { seePrivateDocument(id: $id) { isNew } }', { id: doc.id });
    expect(await isNew('viewer')).toBe(true);
    expect(await isNew('editor')).toBe(false);
    for (const as of ['owner', 'outsider'] as const)
      expect((await open(as)).errors?.[0]?.message).toBe('Document not found');
    expect((await open('viewer')).data.seePrivateDocument).toEqual({ isNew: false });
    expect((await open('viewer')).errors).toBeUndefined();
    expect(await isNew('viewer')).toBe(false);
  });

  it('lets only its owner change it, even when shared with everyone', async () => {
    const doc = await create('editor', { sharedWithAll: true });
    await upload('editor', doc.id).expect(201);
    const fileId = (await list('editor'))[0].files[0].id;
    for (const as of ['owner', 'viewer', 'outsider'] as const) {
      expect((await update(as, doc.id)).errors?.[0]?.message).toBe('Document not found');
      for (const [field, id] of [
        ['deletePrivateDocument', doc.id],
        ['deletePrivateDocumentFile', fileId],
      ]) {
        const res = await gql(as, `mutation($id: ID!) { ${field}(id: $id) }`, { id });
        expect(res.errors?.[0]?.message).toBe('Document not found');
      }
      await upload(as, doc.id).expect(404);
    }
    expect((await list('editor'))[0].files).toHaveLength(1);
  });

  it('keeps what an update leaves out, above all who sees it', async () => {
    const doc = await create('owner', { sharedWithIds: [ids.viewer] });
    const only = (i: Record<string, unknown>) =>
      gql(
        'owner',
        `mutation($id: ID!, $i: PrivateDocumentInput!) { updatePrivateDocument(id: $id, input: $i) { ${FIELDS} } }`,
        { id: doc.id, i },
      );
    expect((await only({ number: 'NEW-1' })).data.updatePrivateDocument).toMatchObject({
      number: 'NEW-1',
      issuer: 'Example Cover',
      notes: 'Covers skiing',
      validUntil: doc.validUntil,
      sharedWith: [{ id: ids.viewer }],
    });
    await only({ sharedWithAll: false, sharedWithIds: [] });
    expect((await only({ issuer: null })).data.updatePrivateDocument).toMatchObject({
      issuer: null,
      number: 'NEW-1',
      sharedWithAll: false,
      sharedWith: [],
    });
    expect(await list('viewer')).toEqual([]);
    expect((await only({ type: 'VISA' })).data.updatePrivateDocument).toMatchObject({
      type: 'VISA',
      number: 'NEW-1',
    });
    // Checked with what is kept.
    const backwards = await only({ validUntil: '2027-02-01' });
    expect(backwards.errors?.[0]?.message).toMatch(/end date/);
  });

  it('adds a document sent twice once, and never touches someone else’s', async () => {
    const id: string = randomUUID();
    const add = (as: Name, number: string, given = id, type: string | null = 'INSURANCE') =>
      gql(
        as,
        `mutation($t: ID!, $id: ID, $i: PrivateDocumentInput!) { createPrivateDocument(tripId: $t, id: $id, input: $i) { ${FIELDS} } }`,
        {
          t: tripId,
          id: given,
          i: { ...INPUT, type, number, sharedWithAll: false, sharedWithIds: [] },
        },
      );
    const both = await Promise.all([add('owner', 'A'), add('owner', 'A')]);
    expect(both.map((r) => r.data?.createPrivateDocument.id)).toEqual([id, id]);
    await add('owner', 'B');
    expect(await list('owner')).toMatchObject([{ id, number: 'B' }]);
    expect((await add('editor', 'C')).errors?.[0]?.message).toBe('Document not found');
    const untyped = await add('owner', 'D', randomUUID(), null);
    expect(untyped.errors?.[0]?.message).toBe('Choose what the document is.');
    expect((await add('owner', 'C', 'not-an-id')).errors?.[0]?.message).toBe('Document not found');
    expect(await list('owner')).toMatchObject([{ id, number: 'B' }]);
  });

  it('refuses people outside the trip, backwards dates and long text', async () => {
    const attempt = async (extra: Record<string, unknown>) =>
      (
        await gql(
          'editor',
          `mutation($t: ID!, $i: PrivateDocumentInput!) { createPrivateDocument(tripId: $t, input: $i) { id } }`,
          { t: tripId, i: { ...INPUT, ...extra } },
        )
      ).errors?.[0]?.message;
    expect(await attempt({ sharedWithIds: [ids.outsider] })).toMatch(/members of this trip/);
    expect(await attempt({ validUntil: '2027-02-01' })).toMatch(/end date/);
    expect(await attempt({ type: 'OTHER', title: ' ' })).toMatch(/name/);
    expect(await attempt({ issuer: 'x'.repeat(201) })).toMatch(/under 200/);
    expect(await list('editor')).toEqual([]);
  });

  it('keeps other kinds, and a name for any, required for other', async () => {
    const visa = await create('viewer', { type: 'VISA', title: ' Maya ' });
    expect(visa).toMatchObject({ type: 'VISA', title: 'Maya' });
    const other = await create('viewer', { type: 'OTHER', title: ' Student card ' });
    expect(other).toMatchObject({ type: 'OTHER', title: 'Student card' });
    const now = await update('viewer', other.id, { type: 'PASSPORT', title: 'Student card' });
    expect(now.data.updatePrivateDocument).toMatchObject({
      type: 'PASSPORT',
      title: 'Student card',
    });
  });

  it('keeps it out of the assistant, the attachments and the calendar feed', async () => {
    const doc = await create('editor', { sharedWithAll: true });
    await upload('editor', doc.id).expect(201);
    const chunks = JSON.stringify(await buildChunks(db, tripId));
    expect(chunks).not.toMatch(/POL-778812|SECRET-DIAGNOSIS|policy\.pdf|Example Cover/);
    const res = await gql(
      'editor',
      'query($t: ID!) { trip(id: $t) { calendarUrl attachments { fileName } bookings { id } } }',
      { t: tripId },
    );
    expect(res.data.trip).toMatchObject({ attachments: [], bookings: [] });
    const feed = await request(server.app).get(new URL(res.data.trip.calendarUrl).pathname);
    expect(feed.status).toBe(200);
    expect(feed.text).not.toMatch(/POL-778812|Example Cover/);
  });

  it('checks the file, and deletes the stored one with its row or its document', async () => {
    const doc = await create('editor');
    await upload('editor', doc.id, Buffer.from('MZ not a document'), 'x.exe').expect(415);
    await request(server.app)
      .post(`/api/documents/${doc.id}/files`)
      .attach('file', PDF, 'p.pdf')
      .expect(401);
    await upload('editor', doc.id).expect(201);
    await upload('editor', doc.id, PDF, 'card.pdf').expect(201);
    expect(storage.files.size).toBe(2);
    const [{ files }] = await list('editor');
    expect(files.map((f: { fileName: string }) => f.fileName)).toEqual(['policy.pdf', 'card.pdf']);
    await gql('editor', 'mutation($id: ID!) { deletePrivateDocumentFile(id: $id) }', {
      id: files[0].id,
    });
    expect(storage.files.size).toBe(1);
    await gql('editor', 'mutation($id: ID!) { deletePrivateDocument(id: $id) }', { id: doc.id });
    expect(storage.files.size).toBe(0);
  });

  it('keeps nothing readable in the database or the file store', async () => {
    const doc = await create('editor', { type: 'OTHER', title: 'Student card' });
    await upload('editor', doc.id).expect(201);
    const row = await db.privateDocument.findUniqueOrThrow({
      where: { id: doc.id },
      include: { files: true },
    });
    expect(JSON.stringify(row)).not.toMatch(
      /Student card|Example Cover|POL-778812|555 0143|skiing|policy/,
    );
    const [stored] = [...storage.files.values()];
    expect(stored!.body.includes('SECRET-DIAGNOSIS')).toBe(false);
    expect(stored!.contentType).toBe('application/octet-stream');
    // An edit keeps it that way, and its owner still reads all of it.
    await update('editor', doc.id, { number: 'POL-2' });
    const after = await db.privateDocument.findUniqueOrThrow({ where: { id: doc.id } });
    expect(after.number).not.toContain('POL-2');
    expect((await list('editor'))[0]).toMatchObject({ number: 'POL-2', notes: 'Covers skiing' });
  });

  const open = (url: string) => {
    const { pathname } = new URL(url);
    return request(server.app).get(pathname).buffer(true);
  };

  it('opens a file by its link, for as long as that person may see it', async () => {
    const doc = await create('editor', { sharedWithIds: [ids.viewer] });
    await upload('editor', doc.id, PDF, 'פוליסה.pdf').expect(201);
    const own = await open((await list('editor'))[0].files[0].url);
    expect(own.status).toBe(200);
    expect(own.body).toEqual(PDF);
    expect(own.headers['content-type']).toBe('application/pdf');
    expect(own.headers['content-disposition']).toBe(
      `inline; filename*=UTF-8''${encodeURIComponent('פוליסה.pdf')}`,
    );
    expect(own.headers['cache-control']).toBe('private, no-store');
    expect(own.headers['x-content-type-options']).toBe('nosniff');

    const { url } = (await list('viewer'))[0].files[0];
    expect((await open(url)).status).toBe(200);
    await update('editor', doc.id);
    expect((await open(url)).status).toBe(404);
    await update('editor', doc.id, { sharedWithAll: true });
    expect((await open(url)).status).toBe(200);
    await db.tripMember.deleteMany({ where: { tripId, userId: ids.viewer } });
    expect((await open(url)).status).toBe(404);
  });

  it('refuses links it did not make, a session among them', async () => {
    for (const link of ['nonsense', tokens.owner])
      expect((await open(`http://x/api/private-files/${link}`)).status).toBe(410);
  });

  it('downloads an email instead of showing it on our own address', async () => {
    const doc = await create('editor');
    const mail = Buffer.from('Subject: Policy\nContent-Type: text/html\n\n<script>1</script>');
    await upload('editor', doc.id, mail, 'policy.bat').expect(201);
    const res = await open((await list('editor'))[0].files[0].url);
    expect(res.headers['content-disposition']).toBe("attachment; filename*=UTF-8''policy.bat.eml");
  });

  it('encrypts what was stored before, once, and reads it the same way before and after', async () => {
    const vault = vaultFor(loadEnv({ ...process.env, NODE_ENV: 'test' }));
    const doc = await db.privateDocument.create({
      data: { tripId, ownerId: ids.editor, type: 'PASSPORT', number: 'X0000000' },
    });
    const storageKey = `private-documents/${doc.id}/old`;
    await storage.put(storageKey, PDF, 'application/pdf');
    await db.privateDocumentFile.create({
      data: {
        documentId: doc.id,
        fileName: 'passport.pdf',
        mimeType: 'application/pdf',
        sizeBytes: PDF.length,
        storageKey,
      },
    });
    const check = async () => {
      const [seen] = await list('editor');
      expect(seen).toMatchObject({ number: 'X0000000', files: [{ fileName: 'passport.pdf' }] });
      expect((await open(seen.files[0].url)).body).toEqual(PDF);
    };
    await check();
    expect(await encryptStored(db, storage, vault)).toMatchObject({ failed: 0 });
    await check();
    const row = await db.privateDocument.findUniqueOrThrow({
      where: { id: doc.id },
      include: { files: true },
    });
    expect(JSON.stringify(row)).not.toMatch(/X0000000|passport\.pdf/);
    expect(storage.files.get(storageKey)!.body.includes('SECRET')).toBe(false);
    expect(await encryptStored(db, storage, vault)).toEqual({
      documents: 0,
      files: 0,
      skipped: 0,
      failed: 0,
    });
    // Stopped after storing the file and before saying so: the next run finishes it.
    await db.privateDocumentFile.updateMany({ where: { storageKey }, data: { encrypted: false } });
    expect(await encryptStored(db, storage, vault)).toMatchObject({ files: 1, failed: 0 });
    await check();
  });

  it('does not start with a key that opens nothing stored', async () => {
    const key = (c: string) => ({ NODE_ENV: 'production', DOCUMENTS_KEY: c.repeat(44) });
    await create('editor');
    await expect(checkDocumentsKey(db, key('z'))).rejects.toThrow(/not the key/);
    await expect(checkDocumentsKey(db, { ...process.env })).resolves.toBeUndefined();
  });

  it('stops password guesses, and counts them for deleting the account too', async () => {
    const guess = async (password: string) =>
      (
        await gql(
          'owner',
          'mutation($i: SignInInput!) { createMobileSession(input: $i) { token } }',
          { i: { email: email('outsider'), password } },
        )
      ).errors?.[0]?.message;
    for (let i = 0; i < 5; i++)
      expect(await guess(`wrong-${i}`)).toBe('Email or password is incorrect.');
    expect(await guess(PASSWORD)).toMatch(/Too many wrong passwords/);
    const own = await gql('outsider', 'mutation($p: String) { deleteAccount(password: $p) }', {
      p: PASSWORD,
    });
    expect(own.errors?.[0]?.message).toMatch(/Too many wrong passwords/);
  });

  it('reads a file for whoever sends it, and a saved one only for its owner', async () => {
    const read = (as: Name, type = 'INSURANCE') =>
      request(server.app)
        .post(`/api/trips/${tripId}/documents/read`)
        .set('Authorization', `Bearer ${tokens[as]}`)
        .field('type', type);
    const sent = await read('viewer').attach('file', POLICY, 'policy.pdf');
    expect(sent.status).toBe(200);
    expect(sent.body).toMatchObject({ number: 'ETC-2047-7781', phone: '+1 202 555 0143' });
    expect(storage.files.size).toBe(0);
    expect((await read('outsider').attach('file', POLICY, 'policy.pdf')).status).toBe(403);
    expect((await read('viewer').attach('file', Buffer.from('text'), 'a.pdf')).status).toBe(415);
    expect((await read('viewer').field('ai', 'yes')).status).toBe(400);
    const passport = await read('viewer', 'PASSPORT').attach('file', POLICY, 'passport.pdf');
    expect(passport.status).toBe(400);

    const doc = await create('viewer', { sharedWithAll: true });
    const fileId = (await upload('viewer', doc.id, POLICY)).body.id;
    const own = await read('viewer').field('fileId', fileId);
    expect(own.body).toMatchObject({ number: 'ETC-2047-7781' });
    expect((await read('owner').field('fileId', fileId)).status).toBe(404);
  });

  it('holds up to 10 files, also when they arrive together', async () => {
    const id = (await create('viewer')).id;
    const sent = await Promise.all(Array.from({ length: 12 }, () => upload('viewer', id)));
    expect(sent.filter((r) => r.status === 201)).toHaveLength(10);
    expect(sent.filter((r) => r.status === 400)).toHaveLength(2);
    expect(storage.files.size).toBe(10);
  });

  it('leaves no stored file behind when a file arrives as the document is deleted', async () => {
    const id = (await create('viewer')).id;
    await Promise.all([
      upload('viewer', id),
      gql('viewer', 'mutation($id: ID!) { deletePrivateDocument(id: $id) }', { id }),
      upload('viewer', id),
    ]);
    expect(storage.files.size).toBe(0);
  });

  it('lists a person’s own documents over their trips, never one shared with them', async () => {
    const other = await db.trip.create({
      data: {
        name: 'Another trip',
        destination: 'Porto',
        startDate: new Date('2027-06-01'),
        endDate: new Date('2027-06-03'),
        members: { create: { userId: ids.editor, role: 'OWNER' } },
      },
    });
    try {
      const mine = await create('editor');
      await create('owner', { sharedWithAll: true });
      const QUERY = '{ myPrivateDocuments { id isMine number trip { id name } } }';
      const res = await gql('editor', QUERY);
      expect(res.errors).toBeUndefined();
      expect(res.data.myPrivateDocuments).toEqual([
        {
          id: mine.id,
          isMine: true,
          number: expect.any(String),
          trip: expect.objectContaining({ id: tripId }),
        },
      ]);
      expect((await gql('outsider', QUERY)).data.myPrivateDocuments).toEqual([]);
    } finally {
      await db.trip.delete({ where: { id: other.id } });
    }
  });

  it('goes when its owner leaves the trip, and a share goes when that member leaves', async () => {
    const mine = await create('editor');
    await upload('editor', mine.id).expect(201);
    const shared = await create('owner', { sharedWithIds: [ids.viewer] });
    const LEAVE = 'mutation($t: ID!, $u: ID!) { removeMember(tripId: $t, userId: $u) }';
    await gql('editor', LEAVE, { t: tripId, u: ids.editor });
    expect(await db.privateDocument.findUnique({ where: { id: mine.id } })).toBeNull();
    expect(storage.files.size).toBe(0);
    await gql('viewer', LEAVE, { t: tripId, u: ids.viewer });
    expect(await db.privateDocumentShare.count({ where: { documentId: shared.id } })).toBe(0);
    // Joining again doesn't bring the access back.
    await db.tripMember.create({ data: { tripId, userId: ids.viewer, role: 'VIEWER' } });
    expect(await list('viewer')).toEqual([]);
  });

  it('goes with its files when the trip or the owner’s account is deleted', async () => {
    const doc = await create('editor');
    await upload('editor', doc.id).expect(201);
    const gone = await gql('editor', 'mutation($p: String) { deleteAccount(password: $p) }', {
      p: PASSWORD,
    });
    expect(gone.errors).toBeUndefined();
    expect(await db.privateDocument.findUnique({ where: { id: doc.id } })).toBeNull();
    expect(storage.files.size).toBe(0);

    const other = await create('viewer');
    await upload('viewer', other.id).expect(201);
    await gql('owner', 'mutation($id: ID!) { deleteTrip(id: $id) }', { id: tripId });
    expect(storage.files.size).toBe(0);
  });
});
