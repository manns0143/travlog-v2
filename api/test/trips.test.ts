import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Trip, TripRole, TripSummary } from '@travlog/shared';
import type { TokenVerifier, VerifiedIdentity } from '../src/auth/identity.ts';
import { createApp } from '../src/app.ts';
import { connectDb, disconnectDb } from '../src/db.ts';
import { TripModel } from '../src/models/trip.model.ts';
import { UserModel } from '../src/models/user.model.ts';

type Person = 'alice' | 'bob' | 'carol';

const identities: Record<string, VerifiedIdentity> = {
  'alice.token.sig': { uid: 'alice-uid', email: 'alice@example.com', name: 'Alice', picture: null },
  'bob.token.sig': { uid: 'bob-uid', email: 'bob@example.com', name: 'Bob', picture: null },
  'carol.token.sig': { uid: 'carol-uid', email: 'carol@example.com', name: 'Carol', picture: null },
};

const fakeVerify: TokenVerifier = async (token) => {
  const identity = identities[token];
  if (!identity) throw new Error('unknown token');
  return identity;
};

const app = createApp({
  allowedOrigins: ['http://localhost:4200'],
  version: 'test',
  verifyToken: fakeVerify,
});

const as = (who: Person) => ({ Authorization: `Bearer ${who}.token.sig` });

/** Database ids of the three test users, filled in before each test. */
const ids = {} as Record<Person, string>;

async function signUp(who: Person, homeCountry?: string): Promise<string> {
  const me = await request(app).get('/me').set(as(who));
  if (homeCountry) await request(app).patch('/me').set(as(who)).send({ homeCountry });
  return me.body.id as string;
}

async function createTrip(who: Person, body: object = { destination: 'VN' }): Promise<Trip> {
  const res = await request(app).post('/trips').set(as(who)).send(body);
  expect(res.status).toBe(201);
  return res.body as Trip;
}

/** Until invites exist (Task 3), add members straight into the database. */
async function addMember(tripId: string, who: Person, role: TripRole): Promise<void> {
  await TripModel.updateOne(
    { _id: tripId },
    { $push: { members: { userId: new mongoose.Types.ObjectId(ids[who]), role } } },
  );
}

describe('/trips', () => {
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await connectDb(mongo.getUri());
    await Promise.all([UserModel.init(), TripModel.init()]);
  });

  afterAll(async () => {
    await disconnectDb();
    await mongo.stop();
  });

  beforeEach(async () => {
    await Promise.all([UserModel.deleteMany({}), TripModel.deleteMany({})]);
    ids.alice = await signUp('alice', 'IN');
    ids.bob = await signUp('bob', 'IN');
    ids.carol = await signUp('carol'); // no home country yet
  });

  describe('POST /trips', () => {
    it('requires sign-in', async () => {
      expect((await request(app).get('/trips')).status).toBe(401);
      expect((await request(app).post('/trips').send({ destination: 'VN' })).status).toBe(401);
    });

    it('creates a trip from just a destination, with sensible defaults', async () => {
      const trip = await createTrip('alice', { destination: 'vn' });
      expect(trip).toMatchObject({
        name: 'Trip to Vietnam',
        origin: 'IN',
        destination: 'VN',
        startDate: null,
        endDate: null,
        myRole: 'owner',
      });
      expect(trip.members).toEqual([
        expect.objectContaining({ userId: ids.alice, name: 'Alice', role: 'owner' }),
      ]);
    });

    it('creates a trip with full details', async () => {
      const trip = await createTrip('alice', {
        name: 'Vietnam 2026',
        destination: 'VN',
        startDate: '2026-11-07',
        endDate: '2026-11-13',
      });
      expect(trip).toMatchObject({
        name: 'Vietnam 2026',
        startDate: '2026-11-07',
        endDate: '2026-11-13',
      });
    });

    it('rejects invalid trips', async () => {
      const bad = [
        { destination: 'XX' }, // unknown country
        { destination: 'VN', startDate: '2026-11-07' }, // start without end
        { destination: 'VN', startDate: '2026-11-13', endDate: '2026-11-07' }, // end before start
        { destination: 'VN', startDate: '2026-01-01', endDate: '2026-12-31' }, // over 90 days
        { destination: 'VN', startDate: '2026-02-30', endDate: '2026-03-02' }, // not a real date
        { destination: 'VN', members: [] }, // unknown field
        {}, // no destination
      ];
      for (const body of bad) {
        const res = await request(app).post('/trips').set(as('alice')).send(body);
        expect(res.status, JSON.stringify(body)).toBe(400);
      }
    });

    it('needs a home country unless an origin is given', async () => {
      const res = await request(app).post('/trips').set(as('carol')).send({ destination: 'VN' });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('home_country_required');

      const withOrigin = await createTrip('carol', { destination: 'VN', origin: 'GB' });
      expect(withOrigin.origin).toBe('GB');
    });
  });

  describe('GET /trips', () => {
    it('lists only my trips: newest first, undated last', async () => {
      await createTrip('alice', {
        name: 'A',
        destination: 'TH',
        startDate: '2026-01-10',
        endDate: '2026-01-15',
      });
      await createTrip('alice', {
        name: 'B',
        destination: 'VN',
        startDate: '2026-11-07',
        endDate: '2026-11-13',
      });
      await createTrip('alice', { name: 'C', destination: 'JP' });
      await createTrip('bob', { name: 'Bob trip', destination: 'FR' });

      const res = await request(app).get('/trips').set(as('alice'));
      const trips = res.body as TripSummary[];
      expect(trips.map((t) => t.name)).toEqual(['B', 'A', 'C']);
      expect(trips[0]).toMatchObject({ myRole: 'owner', memberCount: 1 });
    });
  });

  describe('GET /trips/:id', () => {
    it('shows the trip to members, with their role', async () => {
      const trip = await createTrip('alice');
      await addMember(trip.id, 'bob', 'viewer');

      const asOwner = await request(app).get(`/trips/${trip.id}`).set(as('alice'));
      expect(asOwner.status).toBe(200);
      expect(asOwner.body.myRole).toBe('owner');

      const asViewer = await request(app).get(`/trips/${trip.id}`).set(as('bob'));
      expect(asViewer.status).toBe(200);
      expect(asViewer.body.myRole).toBe('viewer');
      expect(asViewer.body.members).toHaveLength(2);
    });

    it('gives outsiders the same 404 as a trip that does not exist', async () => {
      const trip = await createTrip('alice');
      const outsider = await request(app).get(`/trips/${trip.id}`).set(as('bob'));
      const missing = await request(app)
        .get(`/trips/${new mongoose.Types.ObjectId().toString()}`)
        .set(as('bob'));
      const garbage = await request(app).get('/trips/not-an-id').set(as('bob'));

      for (const res of [outsider, missing, garbage]) {
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: 'trip_not_found' });
      }
    });
  });

  describe('PATCH /trips/:id', () => {
    it('lets an editor rename the trip', async () => {
      const trip = await createTrip('alice');
      await addMember(trip.id, 'bob', 'editor');
      const res = await request(app)
        .patch(`/trips/${trip.id}`)
        .set(as('bob'))
        .send({ name: 'Renamed' });
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Renamed');
    });

    it('refuses viewers (403) and outsiders (404)', async () => {
      const trip = await createTrip('alice');
      await addMember(trip.id, 'bob', 'viewer');

      const viewer = await request(app)
        .patch(`/trips/${trip.id}`)
        .set(as('bob'))
        .send({ name: 'x' });
      expect(viewer.status).toBe(403);

      const outsider = await request(app)
        .patch(`/trips/${trip.id}`)
        .set(as('carol'))
        .send({ name: 'x' });
      expect(outsider.status).toBe(404);
    });

    it('checks dates against the trip as it will be after the change', async () => {
      const trip = await createTrip('alice', {
        destination: 'VN',
        startDate: '2026-11-07',
        endDate: '2026-11-13',
      });

      const endBeforeStart = await request(app)
        .patch(`/trips/${trip.id}`)
        .set(as('alice'))
        .send({ endDate: '2026-11-01' });
      expect(endBeforeStart.status).toBe(400);
      expect(endBeforeStart.body.error).toBe('invalid_dates');

      const cleared = await request(app)
        .patch(`/trips/${trip.id}`)
        .set(as('alice'))
        .send({ startDate: null, endDate: null });
      expect(cleared.status).toBe(200);
      expect(cleared.body.startDate).toBeNull();
    });
  });

  describe('DELETE /trips/:id', () => {
    it('only the owner can delete; afterwards it is gone', async () => {
      const trip = await createTrip('alice');
      await addMember(trip.id, 'bob', 'editor');

      expect((await request(app).delete(`/trips/${trip.id}`).set(as('bob'))).status).toBe(403);
      expect((await request(app).delete(`/trips/${trip.id}`).set(as('alice'))).status).toBe(204);
      expect((await request(app).get(`/trips/${trip.id}`).set(as('alice'))).status).toBe(404);
    });
  });

  it('answers broken JSON with a clear 400', async () => {
    const res = await request(app)
      .post('/trips')
      .set(as('alice'))
      .set('Content-Type', 'application/json')
      .send('{"destination": ');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_json' });
  });
});
