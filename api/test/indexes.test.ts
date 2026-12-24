import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { InviteModel } from '../src/models/invite.model.ts';
import { NoteModel } from '../src/models/note.model.ts';
import { PinModel } from '../src/models/pin.model.ts';
import { RouteLineModel } from '../src/models/route-line.model.ts';
import { StopModel } from '../src/models/stop.model.ts';
import { TripModel } from '../src/models/trip.model.ts';
import { UsageModel } from '../src/models/usage.model.ts';
import { UserModel } from '../src/models/user.model.ts';
import { startDb } from './support/setup.ts';

/** Every query the app runs must use an index ("COLLSCAN" = reading the whole collection). */
describe('indexes', () => {
  let stopDb: () => Promise<void>;

  beforeAll(async () => {
    stopDb = await startDb();
    await Promise.all(
      [StopModel, PinModel, NoteModel, UsageModel, RouteLineModel, InviteModel].map((m) =>
        m.init(),
      ),
    );
  });

  afterAll(async () => {
    await stopDb();
  });

  it('uses an index for every query shape', async () => {
    const id = new mongoose.Types.ObjectId();
    const queries: [string, mongoose.Query<unknown, unknown>][] = [
      ['my trips', TripModel.find({ 'members.userId': id })],
      ['user by sign-in', UserModel.findOne({ firebaseUid: 'x' })],
      ['stops of a trip', StopModel.find({ tripId: id })],
      ['stops of a day', StopModel.find({ tripId: id, date: '2026-11-07' })],
      ['pins of a trip', PinModel.find({ tripId: id, deletedAt: null })],
      ['notes of a trip', NoteModel.find({ tripId: id })],
      ['invite by link', InviteModel.findOne({ tokenHash: 'x' })],
      ['invites of a trip', InviteModel.find({ tripId: id, revokedAt: null })],
      [
        'usage counter',
        UsageModel.findOne({ scope: 'user:x', kind: 'route', period: '2026-11-27' }),
      ],
      ['route-line cache', RouteLineModel.findOne({ key: 'x' })],
    ];

    const scans: string[] = [];
    for (const [name, query] of queries) {
      const plan = JSON.stringify(await query.explain('queryPlanner'));
      if (plan.includes('COLLSCAN')) scans.push(name);
    }
    expect(scans).toEqual([]);
  });
});
