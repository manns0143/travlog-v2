import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Stop, Trip } from '@travlog/shared';
import { StopModel } from '../src/models/stop.model.ts';
import { TripModel } from '../src/models/trip.model.ts';
import mongoose from 'mongoose';
import { app, as, createTrip, resetDb, signUp, startDb, type Person } from './support/setup.ts';

const HANOI = { lat: 21.0287, lng: 105.8524 };
const NINH_BINH = { lat: 20.2506, lng: 105.9745 };
const PHU_QUOC = { lat: 10.2899, lng: 103.984 };

let trip: Trip;
const ids = {} as Record<Person, string>;
let stopDb: () => Promise<void>;

beforeAll(async () => {
  stopDb = await startDb();
  await StopModel.init();
});

afterAll(async () => {
  await stopDb();
});

beforeEach(async () => {
  await Promise.all([resetDb(), StopModel.deleteMany({})]);
  for (const who of ['alice', 'bob', 'carol', 'dave'] as Person[])
    ids[who] = await signUp(who, 'IN');
  trip = await createTrip('alice', {
    name: 'Vietnam 2026',
    destination: 'VN',
    startDate: '2026-11-07',
    endDate: '2026-11-13',
  });
  await addMember('bob', 'editor');
  await addMember('carol', 'viewer');
});

async function addMember(who: Person, role: 'editor' | 'viewer') {
  await TripModel.updateOne(
    { _id: trip.id },
    {
      $push: {
        members: { userId: new mongoose.Types.ObjectId(ids[who]), role, joinedAt: new Date() },
      },
    },
  );
}

const stopsUrl = () => `/trips/${trip.id}/stops`;

async function addStop(who: Person, body: object): Promise<Stop> {
  const res = await request(app).post(stopsUrl()).set(as(who)).send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as Stop;
}

async function itinerary(who: Person = 'alice'): Promise<Stop[]> {
  return (await request(app).get(stopsUrl()).set(as(who))).body as Stop[];
}

const patchTrip = (body: object) =>
  request(app).patch(`/trips/${trip.id}`).set(as('alice')).send(body);

describe('stops', () => {
  it('adds stops to a day, in order, stored as GeoJSON', async () => {
    const lake = await addStop('bob', {
      name: 'Hoan Kiem Lake',
      location: HANOI,
      date: '2026-11-07',
    });
    await addStop('bob', {
      name: 'Old Quarter',
      location: HANOI,
      date: '2026-11-07',
      kind: 'food',
    });

    expect(lake).toMatchObject({ order: 0, kind: 'destination', location: HANOI, arriveBy: null });
    expect((await itinerary()).map((s) => [s.name, s.order])).toEqual([
      ['Hoan Kiem Lake', 0],
      ['Old Quarter', 1],
    ]);

    const raw = await StopModel.findById(lake.id).lean();
    expect(raw?.location).toEqual({ type: 'Point', coordinates: [HANOI.lng, HANOI.lat] });
  });

  it('lets viewers read but not change; outsiders get 404', async () => {
    await addStop('alice', { name: 'Hoan Kiem Lake', location: HANOI });
    expect(await itinerary('carol')).toHaveLength(1);
    expect(
      (await request(app).post(stopsUrl()).set(as('carol')).send({ name: 'x', location: HANOI }))
        .status,
    ).toBe(403);
    expect((await request(app).get(stopsUrl()).set(as('dave'))).status).toBe(404);
  });

  it('only accepts days that belong to the trip', async () => {
    const outside = await request(app)
      .post(stopsUrl())
      .set(as('alice'))
      .send({ name: 'x', location: HANOI, date: '2026-11-20' });
    expect(outside.body.error).toBe('date_outside_trip');

    const unscheduled = await addStop('alice', { name: 'Maybe: Sapa', location: HANOI });
    expect(unscheduled.date).toBeNull();

    const undated = await createTrip('alice', { destination: 'JP' });
    const res = await request(app)
      .post(`/trips/${undated.id}/stops`)
      .set(as('alice'))
      .send({ name: 'Kyoto', location: HANOI, date: '2026-11-07' });
    expect(res.body.error).toBe('trip_has_no_dates');
  });

  it('reorders a day, refusing if the day changed meanwhile', async () => {
    const a = await addStop('alice', { name: 'A', location: HANOI, date: '2026-11-08' });
    const b = await addStop('alice', { name: 'B', location: HANOI, date: '2026-11-08' });
    const c = await addStop('alice', { name: 'C', location: HANOI, date: '2026-11-08' });

    const reordered = await request(app)
      .put(`${stopsUrl()}/order`)
      .set(as('bob'))
      .send({ date: '2026-11-08', stopIds: [c.id, a.id, b.id] });
    expect(reordered.status).toBe(200);
    expect((reordered.body as Stop[]).map((s) => s.name)).toEqual(['C', 'A', 'B']);

    const stale = await request(app)
      .put(`${stopsUrl()}/order`)
      .set(as('bob'))
      .send({ date: '2026-11-08', stopIds: [a.id, b.id] }); // C is missing
    expect(stale.status).toBe(409);
    expect(stale.body.error).toBe('order_mismatch');
  });

  it('moving a stop to another day puts it at the end of that day', async () => {
    await addStop('alice', { name: 'Trang An', location: NINH_BINH, date: '2026-11-09' });
    const lake = await addStop('alice', {
      name: 'Hoan Kiem Lake',
      location: HANOI,
      date: '2026-11-07',
    });

    const moved = await request(app)
      .patch(`${stopsUrl()}/${lake.id}`)
      .set(as('alice'))
      .send({ date: '2026-11-09' });
    expect(moved.body).toMatchObject({ date: '2026-11-09', order: 1 });
  });

  it('keeps flight details only for flight legs', async () => {
    const flight = { number: 'VN1233', departs: '07:30', arrives: '09:40' };
    const road = await addStop('alice', {
      name: 'Ninh Binh',
      location: NINH_BINH,
      arriveBy: 'road',
      flight,
    });
    expect(road.flight).toBeNull();

    const pq = await addStop('alice', {
      name: 'Phu Quoc',
      location: PHU_QUOC,
      arriveBy: 'flight',
      flight,
    });
    expect(pq.flight).toEqual(flight);

    const changed = await request(app)
      .patch(`${stopsUrl()}/${pq.id}`)
      .set(as('alice'))
      .send({ arriveBy: 'boat' });
    expect(changed.body.flight).toBeNull();
  });

  it('deletes a stop; deleting the trip deletes all its stops', async () => {
    const a = await addStop('alice', { name: 'A', location: HANOI });
    await addStop('alice', { name: 'B', location: HANOI });

    expect((await request(app).delete(`${stopsUrl()}/${a.id}`).set(as('bob'))).status).toBe(204);
    expect(await itinerary()).toHaveLength(1);

    await request(app).delete(`/trips/${trip.id}`).set(as('alice'));
    expect(await StopModel.countDocuments({})).toBe(0);
  });

  it('moves the plan with the trip, and protects scheduled stops from date changes', async () => {
    await addStop('alice', { name: 'Day 1', location: HANOI, date: '2026-11-07' });
    await addStop('alice', { name: 'Day 7', location: PHU_QUOC, date: '2026-11-13' });

    // Same 7 days, a week later: the stops move too
    const moved = await patchTrip({ startDate: '2026-11-14', endDate: '2026-11-20' });
    expect(moved.status).toBe(200);
    expect((await itinerary()).map((s) => s.date)).toEqual(['2026-11-14', '2026-11-20']);

    // Shorter trip that would leave "Day 7" outside: refused
    const shorter = await patchTrip({ endDate: '2026-11-18' });
    expect(shorter.status).toBe(409);
    expect(shorter.body.error).toBe('stops_outside_dates');

    // Removing the dates while stops are scheduled: refused
    const cleared = await patchTrip({ startDate: null, endDate: null });
    expect(cleared.body.error).toBe('trip_has_scheduled_stops');
  });

  it('rejects invalid stops', async () => {
    const bad = [
      { name: 'x' }, // no location
      { name: 'x', location: HANOI, time: '25:00' },
      { name: 'x', location: HANOI, kind: 'museum' },
      { name: 'x', location: HANOI, colour: 'red' }, // unknown field
    ];
    for (const body of bad) {
      expect((await request(app).post(stopsUrl()).set(as('alice')).send(body)).status).toBe(400);
    }
  });

  it('has a geo index for "near here" queries', async () => {
    const indexes = await StopModel.collection.indexes();
    expect(indexes.some((index) => index.key['location'] === '2dsphere')).toBe(true);
  });
});
