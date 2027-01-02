/**
 * Backups: what the group can do instead of a plan, at the same time. Builds its own trip.
 * Run with:  pnpm --filter @ogdan/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { buildChunks } from '../src/assistant/chunks.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { MemoryStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';

describe.runIf(run)('Backups', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  let tripId = '';
  let days: { id: string }[] = [];
  let walk = '';
  let museum = '';
  let aquarium = '';

  const send = async (query: string, variables: Record<string, unknown> = {}) =>
    (await owner.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: { message: string; extensions?: object }[];
    };
  const gql = async (query: string, variables: Record<string, unknown> = {}) => {
    const res = await send(query, variables);
    expect(res.errors).toBeUndefined();
    return res.data;
  };
  const refused = async (query: string, variables: Record<string, unknown>) =>
    (await send(query, variables)).errors?.[0]?.message;

  const PROPOSE = 'mutation($i: ProposeActivityInput!) { proposeActivity(input: $i) { id } }';
  const SWITCH = 'mutation($id: ID!) { switchToBackup(activityId: $id) { id startTime } }';
  const SET = 'mutation($id: ID!, $p: ID) { setBackupFor(activityId: $id, planId: $p) { id } }';
  const REMOVE = 'mutation($id: ID!) { removeActivity(activityId: $id) }';
  const RESTORE = 'mutation($id: ID!) { restoreActivity(activityId: $id) { id status } }';
  const UPDATE = 'mutation($i: UpdateActivityInput!) { updateActivity(input: $i) { id title } }';
  const add = async (input: Record<string, unknown>) =>
    (await gql(PROPOSE, { i: { tripId, ...input } })).proposeActivity.id as string;
  /** The first day as people see it: each plan with its time and its backups' titles. */
  const board = async (day = 0) => {
    const { trip } = await gql(
      `query($id: ID!) { trip(id: $id) { days { activities {
        title startTime partOfDay backups { title } } } } }`,
      { id: tripId },
    );
    return trip.days[day].activities.map((a: any) => [
      a.title,
      a.startTime ?? a.partOfDay,
      a.backups.map((b: any) => b.title),
    ]);
  };

  beforeAll(async () => {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: 'test',
      GOOGLE_PLACES_API_KEY: '',
      ASSISTANT_DRIVER: 'demo',
      PLACES_DRIVER: 'demo',
      PLACE_SITE_DAILY_CHECKS: '3',
    });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
    owner = request.agent(server.app);
    await gql('mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }', {
      i: { email: 'demo@nislope.app', password: 'nislope-demo' },
    });
  });

  beforeEach(async () => {
    if (tripId) await db.trip.delete({ where: { id: tripId } });
    const { createTrip } = await gql(
      'mutation($i: CreateTripInput!) { createTrip(input: $i) { id days { id } } }',
      {
        i: {
          name: 'Backups trip',
          destination: 'Lisbon',
          startDate: '2027-06-01',
          endDate: '2027-06-03',
          timeZone: 'Europe/Lisbon',
        },
      },
    );
    tripId = createTrip.id;
    days = createTrip.days;
    walk = await add({ title: 'Walk', dayId: days[0]!.id, startTime: '14:30', scheduleNow: true });
    museum = await add({ title: 'Museum', backupFor: walk });
    aquarium = await add({ title: 'Aquarium', backupFor: walk });
  });

  afterAll(async () => {
    if (tripId) await db.trip.delete({ where: { id: tripId } });
    await server.stop();
    await db.$disconnect();
  });

  it('stay beside their plan, not on the day', async () => {
    expect(await board()).toEqual([['Walk', '14:30', ['Museum', 'Aquarium']]]);
    const { trip } = await gql(
      'query($id: ID!) { trip(id: $id) { proposals { id } unplannedActivities { id } days { plan { stops { activity { title } } } } } }',
      { id: tripId },
    );
    expect(trip.proposals).toEqual([]);
    expect(trip.unplannedActivities).toEqual([]);
    expect(trip.days[0].plan.stops).toHaveLength(1);
  });

  it('switching takes the day and time, and switching back puts everything as it was', async () => {
    await gql(SWITCH, { id: aquarium });
    expect(await board()).toEqual([['Aquarium', '14:30', ['Museum', 'Walk']]]);
    await gql(SWITCH, { id: walk });
    expect(await board()).toEqual([['Walk', '14:30', ['Museum', 'Aquarium']]]);
  });

  it('keeps a part of the day, and follows a plan to another day', async () => {
    await gql(UPDATE, { i: { activityId: walk, dayId: days[1]!.id, partOfDay: 'AFTERNOON' } });
    await gql(SWITCH, { id: museum });
    expect(await board(1)).toEqual([['Museum', 'AFTERNOON', ['Walk', 'Aquarium']]]);
  });

  it('settles two people switching at once on one plan', async () => {
    await Promise.all([send(SWITCH, { id: museum }), send(SWITCH, { id: aquarium })]);
    const day = await board();
    expect(day).toHaveLength(1);
    expect([day[0][0], ...day[0][2]].sort()).toEqual(['Aquarium', 'Museum', 'Walk']);
  });

  it('takes a booked plan’s time from its booking, which stays', async () => {
    await gql(
      'mutation($t: ID!, $i: BookingInput!) { createBooking(tripId: $t, input: $i) { id } }',
      {
        t: tripId,
        i: {
          type: 'DINING',
          title: 'Taberna da Rua',
          address: 'Rua da Rosa 1, Bairro Alto',
          startLocal: '2027-06-01T19:30',
        },
      },
    );
    const dinner = await add({ title: 'Taberna da Rua', dayId: days[0]!.id, scheduleNow: true });
    const pizza = await add({ title: 'Pizza', location: 'Bairro Alto', backupFor: dinner });
    expect((await gql(SWITCH, { id: pizza })).switchToBackup.startTime).toBe('19:30');
    // in the same part of town, and still not what was booked
    const booked = async () =>
      (
        await gql(
          'query($id: ID!) { trip(id: $id) { days { activities { title booking { title } } } } }',
          { id: tripId },
        )
      ).trip.days[0].activities.at(-1);
    expect(await booked()).toEqual({ title: 'Pizza', booking: null });
    // back again, it follows its booking, without a time of its own
    expect((await gql(SWITCH, { id: dinner })).switchToBackup.startTime).toBeNull();
    expect((await booked()).booking.title).toBe('Taberna da Rua');
    // also when what was done instead had moved to another hour
    await gql(SWITCH, { id: pizza });
    await gql(UPDATE, { i: { activityId: pizza, startTime: '22:30' } });
    expect((await gql(SWITCH, { id: dinner })).switchToBackup.startTime).toBeNull();
    // one with its own time, the booking's too, keeps it
    await gql(UPDATE, { i: { activityId: dinner, startTime: '19:30' } });
    await gql(SWITCH, { id: pizza });
    // what was booked leaves the day, and the plan done instead leads to it
    const { trip: switched } = await gql(
      `query($id: ID!, $day: ID!) { trip(id: $id) {
         agenda(dayId: $day) { title }
         days { bookingEntries { booking { title } } activities { title replacedBooking { title } backups { title booking { title } } } }
       } }`,
      { id: tripId, day: days[0]!.id },
    );
    const titles = switched.agenda.map((a: { title: string }) => a.title);
    expect(titles).toContain('Pizza');
    expect(titles).not.toContain('Taberna da Rua');
    expect(switched.days[0].bookingEntries).toEqual([]);
    expect(switched.days[0].activities.at(-1)).toEqual({
      title: 'Pizza',
      replacedBooking: { title: 'Taberna da Rua' },
      backups: [{ title: 'Taberna da Rua', booking: { title: 'Taberna da Rua' } }],
    });
    // and is no clash for it
    const clashes = async () => {
      const { trip } = await gql(
        'query($id: ID!) { trip(id: $id) { days { plan { issues { kind } } } } }',
        { id: tripId },
      );
      return trip.days[0].plan.issues.filter((i: { kind: string }) => i.kind === 'BOOKING_CLASH');
    };
    expect(await clashes()).toEqual([]);
    expect((await gql(SWITCH, { id: dinner })).switchToBackup.startTime).toBe('19:30');
    // also when only the place told that the plan was the booking
    await gql(UPDATE, {
      i: { activityId: dinner, title: 'Noa’s birthday', location: 'Rua da Rosa' },
    });
    await gql(UPDATE, { i: { activityId: pizza, location: null } });
    expect((await booked()).booking.title).toBe('Taberna da Rua');
    await gql(SWITCH, { id: pizza });
    expect(await clashes()).toEqual([]);
    await gql(SWITCH, { id: dinner });
    expect((await booked()).booking.title).toBe('Taberna da Rua');
  });

  it('go and come back with their plan, and one can go by itself', async () => {
    await gql(REMOVE, { id: walk });
    expect(await board()).toEqual([]);
    expect(await refused(SWITCH, { id: museum })).toBe('That plan just changed. Please try again.');
    await gql(RESTORE, { id: walk });
    await gql(REMOVE, { id: museum });
    expect(await board()).toEqual([['Walk', '14:30', ['Aquarium']]]);
    // the plan was switched meanwhile: the removed backup comes back to the new one
    await gql(SWITCH, { id: aquarium });
    expect((await gql(RESTORE, { id: museum })).restoreActivity.status).toBe('BACKUP');
    expect((await board())[0][2].sort()).toEqual(['Museum', 'Walk']);
  });

  it('an idea can become a backup, and go back to the ideas with its day', async () => {
    const idea = await add({ title: 'Surf', dayId: days[2]!.id });
    await gql(SET, { id: idea, p: walk });
    expect((await board())[0][2]).toEqual(['Museum', 'Aquarium', 'Surf']);
    await gql(SET, { id: idea, p: null });
    expect(await db.activity.findUnique({ where: { id: idea } })).toMatchObject({
      status: 'PROPOSED',
      dayId: days[2]!.id,
      backupForId: null,
    });
    expect(await refused(SET, { id: walk, p: museum })).toBe('Only open ideas can become backups.');
  });

  it('refuses a time of its own, a backup of a backup and a sixth one', async () => {
    const own = 'A backup has the day and time of its plan.';
    expect(await refused(UPDATE, { i: { activityId: museum, startTime: '10:00' } })).toBe(own);
    expect(
      await refused(PROPOSE, { i: { tripId, title: 'X', backupFor: walk, startTime: '10:00' } }),
    ).toBe(own);
    expect(
      await refused('mutation($id: ID!) { setActivityTiming(activityId: $id) { id } }', {
        id: museum,
      }),
    ).toBe(own);
    expect(await refused(PROPOSE, { i: { tripId, title: 'X', backupFor: museum } })).toBe(
      'Only plans on the itinerary can have backups.',
    );
    for (const title of ['3', '4', '5']) await add({ title, backupFor: walk });
    expect(await refused(PROPOSE, { i: { tripId, title: '6', backupFor: walk } })).toBe(
      'A plan can have at most 5 backups.',
    );
    // nor through Undo, or by two people at once
    await gql(REMOVE, { id: museum });
    const both = await Promise.all(
      ['6', '7'].map((title) => send(PROPOSE, { i: { tripId, title, backupFor: walk } })),
    );
    expect(both.filter((r) => r.errors)).toHaveLength(1);
    expect(await refused(RESTORE, { id: museum })).toBe('A plan can have at most 5 backups.');
    await gql(REMOVE, { id: aquarium });
    await gql(RESTORE, { id: museum });
    await gql(UPDATE, { i: { activityId: museum, title: 'Tile museum' } });
    expect((await board())[0][2]).toContain('Tile museum');
  });

  it('the assistant knows a backup isn’t planned', async () => {
    const chunk = (await buildChunks(db, tripId)).find((c) => c.sourceId === museum)!;
    expect(chunk.content).toContain(
      'Backup, not planned: only if "Walk" on 2027-06-01 can\'t happen',
    );
    expect(chunk.content).toContain('Time: 14:30');
  });

  describe('suggested by the AI', () => {
    const SUGGEST =
      'mutation($id: ID!, $b: [String!]) { suggestBackups(planId: $id, besides: $b) { title why location durationMinutes onePlace place { googlePlaceId openThen metresAway } } }';
    const ADD =
      'mutation($id: ID!, $b: [BackupInput!]!) { addSuggestedBackups(planId: $id, backups: $b) { id title status openWhenAdded } }';

    it('saves nothing until some are chosen, then adds them in that order', async () => {
      await db.assistantUsage.deleteMany({});
      await db.aiSiteUsage.deleteMany({});
      const { suggestBackups: got } = await gql(SUGGEST, { id: walk });
      expect(got).toHaveLength(5);
      expect(await board()).toEqual([['Walk', '14:30', ['Museum', 'Aquarium']]]);
      const chosen = [got[3], got[0]].map(({ why, place, onePlace: _, ...s }: any) => ({
        ...s,
        description: why,
        googlePlaceId: place?.googlePlaceId,
      }));
      const { addSuggestedBackups: added } = await gql(ADD, { id: walk, b: chosen });
      expect(added.map((a: any) => a.status)).toEqual(['BACKUP', 'BACKUP']);
      const titles = ['Museum', 'Aquarium', got[3].title, got[0].title];
      expect(await board()).toEqual([['Walk', '14:30', titles]]);
      // what's on the trip by now, or was shown, doesn't come up again
      const { suggestBackups: more } = await gql(SUGGEST, { id: walk, b: [got[1].title] });
      const again = more.map((s: any) => s.title);
      for (const i of [0, 1, 3]) expect(again).not.toContain(got[i].title);
    });

    it('checks places on the map for the plan’s time, and keeps one with the backup', async () => {
      await db.aiSiteUsage.deleteMany({});
      const WISHED =
        'mutation($id: ID!, $w: BackupWishes) { suggestBackups(planId: $id, wishes: $w) { title place { googlePlaceId openThen } } }';
      const culture = { id: walk, w: { kinds: ['CULTURE'], note: 'indoors' } };
      const ideas = async () => {
        const { suggestBackups: got } = await gql(WISHED, culture);
        return got.map((s: any) => [s.title, s.place?.openThen ?? null]);
      };
      const always = [
        ['Livraria Bertrand', true],
        ['Tile painting workshop', null],
      ];
      expect(await ideas()).toEqual([
        ...always,
        ['Lisbon Story Centre', true],
        ['National Coach Museum', true],
      ]);
      // three places were looked up, as many as the site may in a day: now nobody vouches for them
      expect((await ideas()).map(([, open]: any) => open)).toEqual([null, null, null, null]);
      await db.aiSiteUsage.deleteMany({});
      await gql(UPDATE, { i: { activityId: walk, startTime: '20:00' } });
      expect(await ideas()).toEqual(always);

      const b = [{ title: 'Bookshop', googlePlaceId: 'demo_livraria_bertrand' }];
      const { addSuggestedBackups: added } = await gql(ADD, { id: walk, b });
      const saved = await db.activity.findUniqueOrThrow({
        where: { id: added[0].id },
        include: { place: true },
      });
      expect(saved.place?.googlePlaceId).toBe('demo_livraria_bertrand');
      expect(added[0].openWhenAdded).toBe(false);

      // what Google Maps said holds for the plan's time, also once it's done instead, and until an edit
      const [open] = (await gql(ADD, { id: walk, b: [{ ...b[0], openThen: true }] }))
        .addSuggestedBackups;
      const stillOpen = async () => {
        const { trip: t } = await gql(
          '{ trip(id: "' +
            tripId +
            '") { days { activities { id openWhenAdded backups { id openWhenAdded } } } } }',
          {},
        );
        return t.days
          .flatMap((d: any) => d.activities.flatMap((a: any) => [a, ...a.backups]))
          .find((a: any) => a.id === open.id).openWhenAdded;
      };
      expect(open.openWhenAdded).toBe(true);
      await gql(UPDATE, { i: { activityId: walk, startTime: '21:00' } });
      expect(await stillOpen()).toBe(false);
      await gql(UPDATE, { i: { activityId: walk, startTime: '20:00' } });
      expect(await stillOpen()).toBe(true);
      const SWITCH = 'mutation($id: ID!) { switchToBackup(activityId: $id) { openWhenAdded } }';
      expect((await gql(SWITCH, { id: open.id })).switchToBackup.openWhenAdded).toBe(true);
      await gql(SWITCH, { id: walk });
      await gql(UPDATE, { i: { activityId: open.id, title: 'Our bookshop' } });
      expect(await stillOpen()).toBe(false);
      await db.aiSiteUsage.deleteMany({});
    });

    it('looks up where a typed plan is, and counts that for the person and the site', async () => {
      await db.aiSiteUsage.deleteMany({});
      await db.assistantUsage.deleteMany({});
      await gql(UPDATE, { i: { activityId: walk, location: 'Pena Palace' } });
      const WISHED =
        'mutation($id: ID!, $w: BackupWishes) { suggestBackups(planId: $id, wishes: $w) { title place { openThen } } }';
      const w = { kinds: ['SHOPPING'], note: 'x'.repeat(5_000) };
      // the only shop is in Lisbon, 25 km from there
      const [error] = (await send(WISHED, { id: walk, w })).errors!;
      expect(error!.message).toMatch(/^Nothing the AI suggested is open/);
      expect(error!.extensions).toMatchObject({ code: 'BAD_USER_INPUT', reason: 'NOTHING_FITS' });
      expect((await db.aiSiteUsage.findFirstOrThrow()).placeChecks).toBe(2);
      expect((await db.assistantUsage.findFirstOrThrow()).placeChecks).toBe(2);
      await db.aiSiteUsage.deleteMany({});
    });

    it('adds all of them or none', async () => {
      const b = ['A', 'B', 'C', 'D'].map((title) => ({ title }));
      expect(await refused(ADD, { id: walk, b })).toBe('A plan can have at most 5 backups.');
      expect(await refused(ADD, { id: walk, b: [] })).toBe('Choose at least one backup to add.');
      expect(await refused(ADD, { id: museum, b: [{ title: 'A' }] })).toBe(
        'Only plans on the itinerary can have backups.',
      );
      // a full plan doesn't use up a question
      await gql(ADD, { id: walk, b: b.slice(0, 3) });
      const asked = () => db.assistantUsage.aggregate({ _sum: { questions: true } });
      const before = await asked();
      expect(await refused(SUGGEST, { id: walk })).toBe('A plan can have at most 5 backups.');
      expect(await asked()).toEqual(before);
      await db.activity.deleteMany({ where: { tripId, title: { in: ['A', 'B', 'C'] } } });
      expect(await board()).toEqual([['Walk', '14:30', ['Museum', 'Aquarium']]]);
    });

    it('is for editors, for plans, and within the daily limit', async () => {
      expect(await refused(SUGGEST, { id: museum })).toBe(
        'Only plans on the itinerary can have backups.',
      );
      await gql(
        'mutation($t: ID!, $i: BookingInput!) { createBooking(tripId: $t, input: $i) { id } }',
        {
          t: tripId,
          i: {
            type: 'STAY',
            title: 'Casa Azul',
            startLocal: '2027-06-01T15:00',
            endLocal: '2027-06-03T11:00',
          },
        },
      );
      const stay = await add({ title: 'Casa Azul', dayId: days[0]!.id, scheduleNow: true });
      expect(await refused(SUGGEST, { id: stay })).toBe('A stay can’t have backups.');
      const { userId } = await db.tripMember.findFirstOrThrow({ where: { tripId } });
      await db.tripMember.updateMany({ where: { tripId }, data: { role: 'VIEWER' } });
      expect(await refused(SUGGEST, { id: walk })).toMatch(/role/);
      expect(await refused(ADD, { id: walk, b: [{ title: 'A' }] })).toMatch(/role/);
      await db.tripMember.updateMany({ where: { tripId }, data: { role: 'OWNER' } });
      await db.assistantUsage.updateMany({ where: { userId }, data: { questions: 1000 } });
      expect(await refused(SUGGEST, { id: walk })).toMatch(/No AI questions left today/);
      await db.assistantUsage.deleteMany({ where: { userId } });
    });
  });
});
