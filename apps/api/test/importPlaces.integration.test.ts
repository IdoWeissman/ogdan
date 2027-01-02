/**
 * Import places end to end against the seeded database, with Claude and Google replaced by fakes
 * that speak their wire formats.
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { MemoryStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64),
]);
const place = (name: string, more = {}) => ({ name, area: '', city: '', note: '', ...more });

describe.runIf(run)('Import places', () => {
  let db: Db;
  let server: App;
  let tripId = '';
  let agent: ReturnType<typeof request.agent>;
  /** What was sent to Claude, and what it answers. */
  let asked: { messages: { content: { type: string; text?: string }[] }[] }[] = [];
  let answer: unknown;
  let searches: { textQuery: string; locationBias?: unknown }[] = [];

  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith('https://api.anthropic.com/')) {
      asked.push(JSON.parse(String(init!.body)));
      return Response.json({
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'claude',
        stop_reason: 'end_turn',
        usage: { input_tokens: 50, output_tokens: 10 },
        content: [{ type: 'text', text: JSON.stringify(answer) }],
      });
    }
    if (url === 'https://maps.app.goo.gl/Tower')
      return new Response(null, {
        status: 302,
        headers: { location: 'https://www.google.com/maps/place/Test+Tower/@38.7,-9.2,17z' },
      });
    if (url.startsWith('https://maps.app.goo.gl/')) return new Response(null, { status: 404 });
    if (url.includes(':searchText')) {
      const body = JSON.parse(String(init!.body)) as (typeof searches)[number];
      searches.push(body);
      const name = body.textQuery.split(',')[0]!;
      if (name.startsWith('Nowhere')) return Response.json({});
      return Response.json({
        places: [
          {
            id: `ChIJimport_${name.replace(/\W/g, '_')}`,
            displayName: { text: name },
            shortFormattedAddress: 'Rua Teste 1',
            location: { latitude: 38.7, longitude: -9.2 },
          },
        ],
      });
    }
    throw new Error(`Unexpected ${url}`);
  };

  const start = (more = {}) =>
    createApp(
      loadEnv({
        ...process.env,
        ASSISTANT_DRIVER: 'claude',
        PLACES_DRIVER: 'google',
        ANTHROPIC_API_KEY: 'test',
        GOOGLE_PLACES_API_KEY: 'test',
        AI_DAILY_PLACE_IMPORTS: '2',
        ...more,
      }),
      db,
      new MemoryStorage(),
      { fetch: fakeFetch },
    );
  const signIn = async (app: App, email: string) => {
    const as = request.agent(app.app);
    await as.post('/graphql').send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email, password: 'nislope-demo' } },
    });
    return as;
  };
  const gql = async (query: string, variables = {}) =>
    (await agent.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: any[];
    };
  const read = (text: string, as = agent) =>
    as.post(`/api/trips/${tripId}/places/read`).field('text', text);
  const IMPORT = `mutation($t: ID!, $p: [ImportedPlaceInput!]!, $now: Boolean, $day: ID) {
    importPlaces(tripId: $t, places: $p, scheduleNow: $now, dayId: $day) {
      id title status description location place { googlePlaceId lat } } }`;

  beforeAll(async () => {
    db = createDb(process.env.DATABASE_URL!);
    server = await start();
    agent = await signIn(server, 'demo@nislope.app');
    const trips = (await gql('{ trips { id name } }')).data.trips as { id: string; name: string }[];
    tripId = trips.find((t) => /lisbon/i.test(t.name))!.id;
  });
  beforeEach(async () => {
    asked = [];
    searches = [];
    answer = { places: [], more: false };
    await db.assistantUsage.updateMany({ data: { imports: 0 } });
    await db.aiSiteUsage.updateMany({ data: { imports: 0 } });
  });
  afterAll(async () => {
    await db.activity.deleteMany({ where: { title: { startsWith: 'Imported ' } } });
    await db.place.deleteMany({ where: { googlePlaceId: { startsWith: 'ChIJimport_' } } });
    await server.stop();
    await db.$disconnect();
  });

  it('finds the places in a text, looks each one up, and says what the trip has already', async () => {
    answer = {
      places: [
        place('Imported Market', { area: 'Cais', note: 'Go hungry.' }),
        place('Imported Bookshop', { city: 'Porto' }),
        place('Nowhere Bar'),
        place('pena palace'),
        place('Imported Market'),
        { name: '' },
      ],
      more: false,
    };
    const res = await read('Things my friend told me to see');
    expect(res.status).toBe(200);
    expect(res.body.places).toMatchObject([
      { name: 'Imported Market', note: 'Go hungry.', onTrip: false, match: { lat: 38.7 } },
      { name: 'Imported Bookshop' },
      { name: 'Nowhere Bar', match: null },
      { name: 'pena palace', onTrip: true },
    ]);
    // another town isn't looked for in this one
    expect(searches.map((s) => s.textQuery)).toContain('Imported Bookshop, Porto');
    expect(searches[0]!.textQuery).toMatch(/^Imported Market, Cais, Lisbon/);
    expect(await db.activity.count({ where: { title: { startsWith: 'Imported ' } } })).toBe(0);
  });

  it('reads a Google Maps link without the AI', async () => {
    const res = await read('Test Tower\nhttps://maps.app.goo.gl/Tower');
    expect(res.body.places).toMatchObject([
      { name: 'Test Tower', match: { address: 'Rua Teste 1' } },
    ]);
    expect(asked).toHaveLength(0);
    expect(searches[0]!.locationBias).toBeTruthy();
  });

  it('reads the text beside a link too, and says what it could not read', async () => {
    const tower = 'https://maps.app.goo.gl/Tower';
    answer = { places: [place('Imported Tavern')], more: false };
    const mixed = await read(`Dinner at Imported Tavern, drinks at the river, then ${tower}`);
    expect(mixed.body).toMatchObject({
      places: [{ name: 'Test Tower' }, { name: 'Imported Tavern' }],
      missed: null,
    });
    const list = await read(`${tower} https://maps.app.goo.gl/List`);
    expect(list.body).toMatchObject({ places: [{ name: 'Test Tower' }], missed: 'link' });
    // a post's caption that names no place: it's the link that couldn't be opened
    answer = { places: [], more: false };
    const post = await read('Check out this amazing video! https://vm.tiktok.com/abc/');
    expect(post.body.error).toMatch(/can’t open that link/);
    const past = await read(`So many good places to eat around here, like ${tower}`);
    expect(past.body).toMatchObject({ places: [{ name: 'Test Tower' }], missed: 'limit' });
  });

  it('never asks the AI before a press, whatever the link holds', async () => {
    const res = await agent
      .post(`/api/trips/${tripId}/places/read`)
      .field('text', 'https://maps.app.goo.gl/Tower"read-all-of-this-and-that-please-now')
      .field('linksOnly', '1');
    expect(res.body.places).toHaveLength(1);
    expect(asked).toHaveLength(0);
  });

  it('sends a screenshot, and refuses other files', async () => {
    answer = { places: [place('Imported Beach')], more: true };
    const url = `/api/trips/${tripId}/places/read`;
    const res = await agent.post(url).attach('file', PNG, 'post.png');
    expect(res.body).toMatchObject({ places: [{ name: 'Imported Beach' }], more: true });
    expect(asked[0]!.messages[0]!.content[0]!.type).toBe('image');
    expect((await agent.post(url).attach('file', Buffer.from('%PDF-1.7'), 'a.png')).status).toBe(
      415,
    );
  });

  it('says so when there is only a link it can’t open', async () => {
    for (const link of ['https://www.instagram.com/p/abc/', 'https://maps.app.goo.gl/List']) {
      const res = await read(link);
      expect(res.status).toBe(422);
      expect(res.body.error).toMatch(/can’t open that link/);
    }
    expect(asked).toHaveLength(0);
  });

  it('asks nothing past the day’s limit or for a text too long, and viewers can’t ask', async () => {
    await read('some places please');
    await read('some places please');
    const res = await read('some places please');
    expect(res.status).toBe(429);
    expect(asked).toHaveLength(2);
    // a link needs no AI, so it still works
    expect((await read('https://maps.app.goo.gl/Tower')).status).toBe(200);
    expect((await read('x'.repeat(20_001))).status).toBe(400);
    expect((await read('places', request.agent(server.app))).status).toBe(401);
    // Daniel only views the trip
    const viewer = await signIn(server, 'daniel@nislope.app');
    expect((await read('places', viewer)).status).toBe(403);
    expect(asked).toHaveLength(2);
  });

  it('adds the chosen ones as ideas or as plans, all or none', async () => {
    const p = [
      {
        title: 'Imported Market',
        description: 'Go hungry.',
        googlePlaceId: 'ChIJimport_Imported_Market',
      },
      { title: 'Imported Bar', location: 'Chiado' },
    ];
    const ideas = await gql(IMPORT, { t: tripId, p });
    expect(ideas.data.importPlaces).toMatchObject([
      { status: 'PROPOSED', description: 'Go hungry.', place: { lat: 38.7 } },
      { status: 'PROPOSED', location: 'Chiado', place: null },
    ]);
    // Undo takes an idea back, until someone else has voted for it
    const TAKE_BACK = 'mutation($id: ID!) { removeActivity(activityId: $id) }';
    const [market, bar] = ideas.data.importPlaces as { id: string }[];
    const other = await db.tripMember.findFirstOrThrow({
      where: { tripId, role: 'EDITOR', user: { email: { not: 'demo@nislope.app' } } },
    });
    await db.vote.create({ data: { activityId: bar!.id, userId: other.userId } });
    expect((await gql(TAKE_BACK, { id: market!.id })).data.removeActivity).toBe(true);
    expect((await gql(TAKE_BACK, { id: bar!.id })).errors?.[0].message).toMatch(/already voted/);
    await db.activity.update({ where: { id: bar!.id }, data: { createdById: other.userId } });
    expect((await gql(TAKE_BACK, { id: bar!.id })).errors?.[0].message).toMatch(/^Only the person/);
    expect(
      await db.activity.findMany({ where: { id: { in: [market!.id, bar!.id] } } }),
    ).toHaveLength(1);

    const day = (await gql('query($t: ID!) { trip(id: $t) { days { id } } }', { t: tripId })).data
      .trip.days[1].id as string;
    const plans = await gql(IMPORT, { t: tripId, p, now: true, day });
    const rows = await db.activity.findMany({
      where: { id: { in: plans.data.importPlaces.map((a: { id: string }) => a.id) } },
      orderBy: { position: 'asc' },
    });
    expect(rows.map((r) => [r.title, r.dayId, r.status])).toEqual([
      ['Imported Market', day, 'SCHEDULED'],
      ['Imported Bar', day, 'SCHEDULED'],
    ]);
    // one Google no longer has goes in without its pin
    const gone = await gql(IMPORT, {
      t: tripId,
      p: [{ title: 'Imported Ruin', googlePlaceId: 'ChIJgone' }, p[0]],
    });
    expect(gone.data.importPlaces).toMatchObject([{ place: null }, { place: { lat: 38.7 } }]);
    const before = await db.activity.count();
    const bad = await gql(IMPORT, { t: tripId, p: [p[0], { title: ' ' }] });
    expect(bad.errors?.[0].message).toBe('Title is required.');
    expect((await gql(IMPORT, { t: tripId, p: Array(16).fill(p[1]) })).errors).toBeTruthy();
    expect(await db.activity.count()).toBe(before);
  });
});
