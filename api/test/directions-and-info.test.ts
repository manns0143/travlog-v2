import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { PlaceInfo, RouteResult } from '@travlog/shared';
import { createApp } from '../src/app.ts';
import type { GoogleApi } from '../src/google/google-api.ts';
import { UsageModel } from '../src/models/usage.model.ts';
import { dayPeriod } from '../src/services/usage.service.ts';
import { fakeGoogle } from './support/fake-google.ts';
import { as, fakeVerify, resetDb, signUp, startDb } from './support/setup.ts';

const FROM = { lat: 21.0287, lng: 105.8524 };
const TO = { lat: 21.0293, lng: 105.8355 };
const PHOTO = 'places/ChIJ_hoan_kiem_1/photos/AUc7tX_photo_reference_1';

const info: PlaceInfo = {
  placeId: 'ChIJ_hoan_kiem_1',
  rating: 4.6,
  ratingCount: 1234,
  openNow: true,
  hours: ['Monday: Open 24 hours'],
  reviews: [],
  photos: [],
  googleMapsUri: null,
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
    computeRoute: vi.fn(async ({ mode }): Promise<RouteResult> => ({
      mode,
      distanceMeters: 2100,
      durationSeconds: 1700,
      polyline: 'abc',
    })),
    placeInfo: vi.fn(async () => info),
    photoUrl: vi.fn(async () => 'https://lh3.googleusercontent.com/photo-1'),
  });
  app = createApp({
    allowedOrigins: ['http://localhost:4200'],
    version: 'test',
    verifyToken: fakeVerify,
    google,
  });
});

const route = (body: object) => request(app).post('/routes').set(as('alice')).send(body);

describe('routes', () => {
  it('counts each mode against its own limit', async () => {
    expect((await route({ from: FROM, to: TO, mode: 'walk' })).status).toBe(200);
    expect((await route({ from: FROM, to: TO, mode: 'drive' })).status).toBe(200);
    expect((await route({ from: FROM, to: TO, mode: 'driveTraffic' })).status).toBe(200);
    const bike = await route({ from: FROM, to: TO, mode: 'motorbike' });
    expect(bike.body).toMatchObject({ mode: 'motorbike', durationSeconds: 1700 });

    expect(await usage('route')).toBe(2);
    expect(await usage('routePro')).toBe(1);
    expect(await usage('routeBike')).toBe(1);
  });

  it('rejects bad requests before calling Google', async () => {
    const bad = [
      { from: FROM, to: TO, mode: 'teleport' },
      { from: FROM, mode: 'walk' },
      { from: { lat: 999, lng: 0 }, to: TO, mode: 'walk' },
    ];
    for (const body of bad) expect((await route(body)).status).toBe(400);
    expect(google.computeRoute).not.toHaveBeenCalled();
  });

  it('answers 404 when there is no route for that mode', async () => {
    vi.mocked(google.computeRoute).mockResolvedValueOnce(null);
    const res = await route({ from: FROM, to: TO, mode: 'walk' });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('no_route');
  });

  it('stops motorbike routes at 40 a day per person', async () => {
    await UsageModel.create({
      scope: `user:${aliceId}`,
      kind: 'routeBike',
      period: dayPeriod(new Date()),
      n: 40,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    const res = await route({ from: FROM, to: TO, mode: 'motorbike' });
    expect(res.status).toBe(429);
    expect(google.computeRoute).not.toHaveBeenCalled();
  });
});

describe('place info and photos', () => {
  it('returns reviews and hours, and counts them', async () => {
    const res = await request(app).get('/places/ChIJ_hoan_kiem_1/info').set(as('alice'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual(info);
    expect(await usage('placeInfo')).toBe(1);
  });

  it('returns a photo link, limits the size, and is not mistaken for a place id', async () => {
    const res = await request(app)
      .get(`/places/photo?name=${encodeURIComponent(PHOTO)}&w=5000`)
      .set(as('alice'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ url: 'https://lh3.googleusercontent.com/photo-1' });
    expect(google.photoUrl).toHaveBeenCalledWith(PHOTO, 1600); // clamped
    expect(await usage('photo')).toBe(1);
    expect(await usage('details')).toBe(0); // "photo" wasn't read as a place id

    const bad = await request(app).get('/places/photo?name=not-a-photo').set(as('alice'));
    expect(bad.status).toBe(400);
  });
});
