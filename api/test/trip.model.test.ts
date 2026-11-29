import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../src/db.ts';
import { TripModel } from '../src/models/trip.model.ts';

const alice = new mongoose.Types.ObjectId();
const bob = new mongoose.Types.ObjectId();

function validTrip() {
  return {
    name: 'Vietnam 2026',
    origin: 'IN',
    destination: 'VN',
    startDate: '2026-11-07',
    endDate: '2026-11-13',
    members: [{ userId: alice, role: 'owner' as const }],
    createdBy: alice,
  };
}

describe('Trip model', () => {
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await connectDb(mongo.getUri());
    await TripModel.init();
  });

  afterAll(async () => {
    await disconnectDb();
    await mongo.stop();
  });

  beforeEach(async () => {
    await TripModel.deleteMany({});
  });

  it('saves a valid trip with its owner', async () => {
    const trip = await TripModel.create(validTrip());
    expect(trip.members[0]?.role).toBe('owner');
    expect(trip.members[0]?.joinedAt).toBeInstanceOf(Date);
  });

  it('allows a trip with no dates ("I have been to Vietnam")', async () => {
    const trip = await TripModel.create({ ...validTrip(), startDate: null, endDate: null });
    expect(trip.startDate).toBeNull();
  });

  it('rejects a trip with no owner or two owners', async () => {
    await expect(
      TripModel.create({ ...validTrip(), members: [{ userId: alice, role: 'editor' }] }),
    ).rejects.toThrow(/exactly one owner/);

    await expect(
      TripModel.create({
        ...validTrip(),
        members: [
          { userId: alice, role: 'owner' },
          { userId: bob, role: 'owner' },
        ],
      }),
    ).rejects.toThrow(/exactly one owner/);
  });

  it('has an index for finding all trips of a member', async () => {
    const indexes = await TripModel.collection.indexes();
    expect(indexes.some((index) => index.key['members.userId'] === 1)).toBe(true);
  });
});
