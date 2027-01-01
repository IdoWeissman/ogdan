/**
 * The weather at a trip's destination, end to end against the seeded database (Open-Meteo from a
 * fake). Run with:
 *   pnpm db:seed && pnpm --filter @ogdan/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { localDate } from '../src/lib/time.js';
import { MemoryStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';

describe.runIf(run)('Trip weather', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  let tripId = '';
  let dates = { startDate: new Date(), endDate: new Date() };
  let up = false;

  const today = localDate(new Date(), 'Europe/Lisbon');
  const day = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000);
  const fakeFetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (!up) return new Response('busy', { status: 503 });
    if (url.hostname.startsWith('geocoding'))
      return Response.json({
        results: [
          { latitude: 38.7, longitude: -9.1, country: 'Portugal', timezone: 'Europe/Lisbon' },
        ],
      });
    return Response.json({
      current: { temperature_2m: 17.6, weather_code: 0 },
      hourly: { time: [], weather_code: [] },
      daily: {
        time: [today],
        weather_code: [3],
        temperature_2m_max: [19],
        temperature_2m_min: [11],
        sunrise: [`${today}T07:50`],
        sunset: [`${today}T17:20`],
      },
    });
  }) as typeof fetch;

  const ask = async () => {
    const { body } = await owner.post('/graphql').send({
      query: `query($id: ID!) { trip(id: $id) {
        weather { date temperature condition until next sunrise sunset }
        forecast { date low high condition from until sunrise sunset }
      } }`,
      variables: { id: tripId },
    });
    expect(body.errors).toBeUndefined();
    return body.data.trip;
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test', WEATHER_DRIVER: 'open-meteo' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { fetch: fakeFetch, mailer: null });
    owner = request.agent(server.app);
    await owner.post('/graphql').send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email: 'demo@nislope.app', password: 'nislope-demo' } },
    });
    const trip = await db.trip.findFirstOrThrow({ where: { name: 'Lisbon with the crew' } });
    tripId = trip.id;
    dates = { startDate: trip.startDate, endDate: trip.endDate };
  });

  afterAll(async () => {
    await db.trip.update({ where: { id: tripId }, data: dates });
    await server.stop();
    await db.$disconnect();
  });

  it('is null, not an error, while Open-Meteo is down, and comes back with it', async () => {
    await db.trip.update({
      where: { id: tripId },
      data: { startDate: day(-1), endDate: day(1) },
    });
    expect(await ask()).toMatchObject({ weather: null, forecast: [] });
    up = true;
    expect(await ask()).toMatchObject({
      weather: {
        temperature: 18,
        condition: 'CLEAR',
        until: null,
        sunrise: '07:50',
        sunset: '17:20',
      },
      forecast: [{ low: 11, high: 19, condition: 'CLOUDY', from: null, until: null }],
    });
  });

  it('is null once the trip is over, and more than a week before it', async () => {
    await db.trip.update({
      where: { id: tripId },
      data: { startDate: day(-3), endDate: day(-1) },
    });
    expect(await ask()).toMatchObject({ weather: null, forecast: [] });
    await db.trip.update({
      where: { id: tripId },
      data: { startDate: day(8), endDate: day(9) },
    });
    expect(await ask()).toMatchObject({ weather: null, forecast: [] });
  });
});
