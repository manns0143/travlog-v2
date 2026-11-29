import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { PlaceLocation, PlaceSuggestion } from '@travlog/shared';
import { createApp } from '../src/app.ts';
import type { GoogleApi } from '../src/google/google-api.ts';
import { GoogleError } from '../src/google/google-http.ts';
import { UsageModel } from '../src/models/usage.model.ts';
import { dayPeriod } from '../src/services/usage.service.ts';
import { fakeGoogle } from './support/fake-google.ts';
import {
  app as appWithoutGoogle,
  as,
  fakeVerify,
  resetDb,
  signUp,
  startDb,
} from './support/setup.ts';

const SESSION = 'session-1234';

const suggestions: PlaceSuggestion[] = [
  { placeId: 'ChIJ_hoan_kiem_1', name: 'Hoan Kiem Lake', secondary: 'Hanoi, Vietnam', types: [] },
];

const place: PlaceLocation = {
  placeId: 'ChIJ_hoan_kiem_1',
  address: 'Hoan Kiem, Hanoi, Vietnam',
  location: { lat: 21.0287, lng: 105.8524 },
  types: [],
};

let google: GoogleApi;
let app: ReturnType<typeof createApp>;
let aliceId: string;
let stopDb: () => Promise<void>;

async function usage(kind: string): Promise<number> {
  const doc = await UsageModel.findOne({
    scope: `user:${aliceId}`,
    kind,
    period: dayPeriod(new Date()),
  }).lean();
  return doc?.n ?? 0;
}

beforeAll(async () => {
  stopDb = await startDb();
  await UsageModel.init();
});

afterAll(async () => {
  await stopDb();
});

beforeEach(async () => {
  await Promise.all([resetDb(), UsageModel.deleteMany({})]);
  aliceId = await signUp('alice', 'IN');
  google = fakeGoogle({
    autocomplete: vi.fn(async () => suggestions),
    placeDetails: vi.fn(async () => place),
  });
  app = createApp({
    allowedOrigins: ['http://localhost:4200'],
    version: 'test',
    verifyToken: fakeVerify,
    google,
    googleBrowserKey: 'browser-key-123',
  });
});

const search = (body: object) =>
  request(app).post('/places/autocomplete').set(as('alice')).send(body);

describe('places and maps', () => {
  it('requires sign-in', async () => {
    expect((await request(app).post('/places/autocomplete').send({})).status).toBe(401);
    expect((await request(app).get('/maps/key')).status).toBe(401);
  });

  it('searches through Google and returns suggestions', async () => {
    const res = await search({
      input: '  hoan kiem ',
      sessionToken: SESSION,
      country: 'vn',
      near: { lat: 21, lng: 105.8 },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(suggestions);
    expect(google.autocomplete).toHaveBeenCalledWith({
      input: 'hoan kiem',
      sessionToken: SESSION,
      regionCode: 'VN',
      near: { lat: 21, lng: 105.8 },
    });
  });

  it('rejects bad searches before calling Google or counting anything', async () => {
    const bad = [
      { input: '', sessionToken: SESSION },
      { input: 'x'.repeat(101), sessionToken: SESSION },
      { input: 'hoan' }, // no session token
      { input: 'hoan', sessionToken: SESSION, near: { lat: 200, lng: 0 } },
      { input: 'hoan', sessionToken: SESSION, extra: true },
    ];
    for (const body of bad) {
      expect((await search(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(google.autocomplete).not.toHaveBeenCalled();
    expect(await usage('autocomplete')).toBe(0);
  });

  it('counts each search and stops at the daily limit', async () => {
    await search({ input: 'hoan', sessionToken: SESSION });
    expect(await usage('autocomplete')).toBe(1);

    await UsageModel.updateOne(
      { scope: `user:${aliceId}`, kind: 'autocomplete' },
      { $set: { n: 400 } },
    );
    const res = await search({ input: 'hoan', sessionToken: SESSION });
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('daily_limit_reached');
    expect(google.autocomplete).toHaveBeenCalledTimes(1);
  });

  it('looks up a place’s position, and validates the request', async () => {
    const res = await request(app)
      .get(`/places/ChIJ_hoan_kiem_1?session=${SESSION}`)
      .set(as('alice'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual(place);
    expect(google.placeDetails).toHaveBeenCalledWith('ChIJ_hoan_kiem_1', SESSION);

    expect((await request(app).get('/places/bad%20id!').set(as('alice'))).status).toBe(400);
    expect(
      (await request(app).get('/places/ChIJ_hoan_kiem_1?session=x').set(as('alice'))).status,
    ).toBe(400);
  });

  it('hides Google’s errors behind a friendly 502', async () => {
    vi.mocked(google.placeDetails).mockRejectedValueOnce(
      new GoogleError(500, 'secret internal detail'),
    );
    const res = await request(app).get('/places/ChIJ_hoan_kiem_1').set(as('alice'));
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('google_unavailable');
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
  });

  it('hands out the map key and counts a map load', async () => {
    const res = await request(app).get('/maps/key').set(as('alice'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ key: 'browser-key-123' });
    expect(await usage('map')).toBe(1);
  });

  it('answers 503 when Google isn’t set up, instead of crashing', async () => {
    const search503 = await request(appWithoutGoogle)
      .post('/places/autocomplete')
      .set(as('alice'))
      .send({ input: 'hoan', sessionToken: SESSION });
    expect(search503.status).toBe(503);
    expect(search503.body.error).toBe('google_not_configured');

    expect((await request(appWithoutGoogle).get('/maps/key').set(as('alice'))).status).toBe(503);
  });
});
