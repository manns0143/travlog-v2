import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { DayLines, LatLng, RouteResult, Trip } from '@travlog/shared';
import { createApp } from '../src/app.ts';
import type { GoogleApi } from '../src/google/google-api.ts';
import { GoogleError } from '../src/google/google-http.ts';
import { segmentsForDay } from '../src/itinerary/segments.ts';
import { RouteLineModel } from '../src/models/route-line.model.ts';
import { StopModel } from '../src/models/stop.model.ts';
import { TripModel } from '../src/models/trip.model.ts';
import { UsageModel } from '../src/models/usage.model.ts';
import { dayPeriod } from '../src/services/usage.service.ts';
import { fakeGoogle } from './support/fake-google.ts';
import { as, fakeVerify, resetDb, signUp, startDb, type Person } from './support/setup.ts';

const p = (n: number): LatLng => ({ lat: 21 + n / 100, lng: 105 + n / 100 });

describe('segmentsForDay (pure)', () => {
  it('joins road legs into one line, broken by boat, cable car and flight legs', () => {
    const segments = segmentsForDay([
      { location: p(1), arriveBy: 'flight' }, // first stop: ignored, nothing before it
      { location: p(2), arriveBy: null }, // road
      { location: p(3), arriveBy: 'road' },
      { location: p(4), arriveBy: 'boat' },
      { location: p(5), arriveBy: null },
      { location: p(6), arriveBy: 'flight' },
    ]);
    expect(segments).toEqual([
      { type: 'road', points: [p(1), p(2), p(3)], polyline: null },
      { type: 'boat', from: p(3), to: p(4) },
      { type: 'road', points: [p(4), p(5)], polyline: null },
      { type: 'flight', from: p(5), to: p(6) },
    ]);
  });

  it('has nothing to draw for zero or one stop', () => {
    expect(segmentsForDay([])).toEqual([]);
    expect(segmentsForDay([{ location: p(1), arriveBy: null }])).toEqual([]);
  });

  it('splits long road runs into connected parts of at most 12 points', () => {
    const segments = segmentsForDay(
      Array.from({ length: 13 }, (_, i) => ({ location: p(i), arriveBy: null })),
    );
    expect(segments).toHaveLength(2);
    const [first, second] = segments as { points: LatLng[] }[];
    expect(first!.points).toHaveLength(12);
    expect(second!.points).toEqual([p(11), p(12)]); // starts where the first ended
  });
});

describe('GET /lines/:tripId', () => {
  let google: GoogleApi;
  let app: ReturnType<typeof createApp>;
  let trip: Trip;
  const ids = {} as Record<Person, string>;
  let stopDb: () => Promise<void>;

  beforeAll(async () => {
    stopDb = await startDb();
    await Promise.all([StopModel.init(), RouteLineModel.init(), UsageModel.init()]);
  });

  afterAll(async () => {
    await stopDb();
  });

  beforeEach(async () => {
    await Promise.all([
      resetDb(),
      StopModel.deleteMany({}),
      RouteLineModel.deleteMany({}),
      UsageModel.deleteMany({}),
    ]);
    for (const who of ['alice', 'bob', 'carol'] as Person[]) ids[who] = await signUp(who, 'IN');

    google = fakeGoogle({
      computeRoute: vi.fn(async ({ mode }): Promise<RouteResult> => ({
        mode,
        distanceMeters: 1000,
        durationSeconds: 600,
        polyline: 'encoded-road-line',
      })),
    });
    app = createApp({
      allowedOrigins: ['http://localhost:4200'],
      version: 'test',
      verifyToken: fakeVerify,
      google,
    });

    const created = await request(app).post('/trips').set(as('alice')).send({
      name: 'Vietnam 2026',
      destination: 'VN',
      startDate: '2026-11-07',
      endDate: '2026-11-13',
    });
    trip = created.body as Trip;
    await TripModel.updateOne(
      { _id: trip.id },
      {
        $push: {
          members: {
            userId: new mongoose.Types.ObjectId(ids.bob),
            role: 'viewer',
            joinedAt: new Date(),
          },
        },
      },
    );
  });

  async function addStop(name: string, location: LatLng, extra: object = {}) {
    const res = await request(app)
      .post(`/trips/${trip.id}/stops`)
      .set(as('alice'))
      .send({ name, location, date: '2026-11-07', ...extra });
    expect(res.status).toBe(201);
  }

  const lines = (who: Person = 'alice', date = '2026-11-07') =>
    request(app).get(`/lines/${trip.id}?date=${date}`).set(as(who));

  async function routeUsage(): Promise<number> {
    const doc = await UsageModel.findOne({
      scope: `user:${ids.alice}`,
      kind: 'route',
      period: dayPeriod(new Date()),
    }).lean();
    return doc?.n ?? 0;
  }

  it('draws a day: roads from Google, boats without, and caches the road for everyone', async () => {
    await addStop('Hotel', p(1));
    await addStop('Lake', p(2));
    await addStop('Island', p(3), { arriveBy: 'boat' });

    const first = await lines();
    expect(first.status).toBe(200);
    expect((first.body as DayLines).segments).toEqual([
      { type: 'road', points: [p(1), p(2)], polyline: 'encoded-road-line' },
      { type: 'boat', from: p(2), to: p(3) },
    ]);

    const second = await lines('bob'); // another member, same day
    expect(second.body).toEqual(first.body);
    expect(google.computeRoute).toHaveBeenCalledTimes(1); // served from the cache
    expect(await routeUsage()).toBe(1);
  });

  it('sends the stops in between to Google, in order', async () => {
    await addStop('A', p(1));
    await addStop('B', p(2));
    await addStop('C', p(3));
    await lines();
    expect(google.computeRoute).toHaveBeenCalledWith({
      from: p(1),
      to: p(3),
      via: [p(2)],
      mode: 'drive',
    });
  });

  it('lets members see lines; outsiders get 404; bad dates get 400', async () => {
    expect((await lines('bob')).status).toBe(200);
    expect((await lines('carol')).status).toBe(404);
    expect((await lines('alice', 'tomorrow')).status).toBe(400);
  });

  it('when Google fails, draws a straight line and does not retry for a day', async () => {
    vi.mocked(google.computeRoute).mockRejectedValue(new GoogleError(500, 'down'));
    await addStop('A', p(1));
    await addStop('B', p(2));

    const first = await lines();
    expect(first.status).toBe(200);
    expect(first.body.segments[0].polyline).toBeNull();

    await lines();
    expect(google.computeRoute).toHaveBeenCalledTimes(1); // the failure was remembered
  });

  it('when the route limit is reached, draws straight lines instead of failing', async () => {
    await UsageModel.create({
      scope: `user:${ids.alice}`,
      kind: 'route',
      period: dayPeriod(new Date()),
      n: 300,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    await addStop('A', p(1));
    await addStop('B', p(2));

    const res = await lines();
    expect(res.status).toBe(200);
    expect(res.body.segments[0].polyline).toBeNull();
    expect(google.computeRoute).not.toHaveBeenCalled();
  });

  it('only includes that day’s stops', async () => {
    await addStop('Day 1 A', p(1));
    await addStop('Day 1 B', p(2));
    await addStop('Day 2', p(9), { date: '2026-11-08' });

    const res = await lines();
    expect(res.body.segments).toHaveLength(1);
    expect(res.body.segments[0].points).toEqual([p(1), p(2)]);
  });
});
