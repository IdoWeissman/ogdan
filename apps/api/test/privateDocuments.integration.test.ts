/**
 * Private documents, end to end with several signed-in members of a trip: only the owner sees one
 * until they share it, and nothing the group reads ever holds it. Run with:
 *   pnpm --filter @ogdan/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { buildChunks } from '../src/assistant/chunks.js';
import { hashPassword } from '../src/auth/passwords.js';
import { loadEnv } from '../src/config.js';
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
      { id, i: { ...INPUT, ...extra } },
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

  it('keeps other kinds, and a name only for the ones that need it', async () => {
    const visa = await create('viewer', { type: 'VISA', title: 'ignored' });
    expect(visa).toMatchObject({ type: 'VISA', title: null });
    const other = await create('viewer', { type: 'OTHER', title: ' Student card ' });
    expect(other).toMatchObject({ type: 'OTHER', title: 'Student card' });
    const now = await update('viewer', other.id, { type: 'PASSPORT', title: 'Student card' });
    expect(now.data.updatePrivateDocument).toMatchObject({ type: 'PASSPORT', title: null });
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
