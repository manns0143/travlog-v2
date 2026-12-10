import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { countryName, type PlaceSearchHit } from '@travlog/shared';
import { createApp } from '../src/app.ts';
import type { GoogleApi } from '../src/google/google-api.ts';
import { UsageModel } from '../src/models/usage.model.ts';
import { dayPeriod } from '../src/services/usage.service.ts';
import { LIMITS } from '../src/usage/limits.ts';
import { fakeGoogle } from './support/fake-google.ts';
import { as, fakeVerify, resetDb, signUp, startDb } from './support/setup.ts';

const HIT: PlaceSearchHit = {
  placeId: 'ChIJ_banh_mi_25',
  name: 'Banh Mi 25',
  address: '25 Hang Ca, Hanoi',
  location: { lat: 21.03, lng: 105.85 },
  types: ['restaurant'],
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
  google = fakeGoogle({ textSearch: vi.fn(async () => [HIT]) });
  app = createApp({
    allowedOrigins: ['http://localhost:4200'],
    version: 'test',
    verifyToken: fakeVerify,
    google,
  });
});

const search = (body: object) => request(app).post('/places/search').set(as('alice')).send(body);

describe('POST /places/search', () => {
  it('returns places with positions, names the country in the search, and counts it', async () => {
    const near = { lat: 21, lng: 105.8 };
    const res = await search({ query: 'banh mi', country: 'vn', near });

    expect(res.status).toBe(200);
    expect(res.body).toEqual([HIT]);
    expect(google.textSearch).toHaveBeenCalledWith({
      query: `banh mi, ${countryName('VN')}`,
      regionCode: 'VN',
      near,
    });
    expect(await usage('textSearch')).toBe(1);
    expect(await usage('autocomplete')).toBe(0); // its own allowance
  });

  it('rejects bad requests before calling Google or counting', async () => {
    const bad = [
      { query: 'b' },
      { query: 'banh mi', country: 'XX' },
      { query: 'banh mi', extra: 1 },
    ];
    for (const body of bad) expect((await search(body)).status).toBe(400);
    expect(google.textSearch).not.toHaveBeenCalled();
    expect(await usage('textSearch')).toBe(0);
  });

  it('stops at the daily allowance', async () => {
    await UsageModel.create({
      scope: `user:${aliceId}`,
      kind: 'textSearch',
      period: dayPeriod(new Date()),
      n: LIMITS.textSearch.perUserPerDay,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    const res = await search({ query: 'banh mi' });
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('daily_limit_reached');
    expect(google.textSearch).not.toHaveBeenCalled();
  });
});
