import type { Types } from 'mongoose';
import type { TripRole } from '@travlog/shared';
import { TripModel } from '../models/trip.model.ts';

export const MAX_MEMBERS = 50;

/**
 * ONE atomic update: add the member only if they're not in the trip yet
 * AND the trip has fewer than MAX_MEMBERS people. Safe against double taps and races.
 */
export async function addMemberIfAbsent(
  tripId: Types.ObjectId,
  userId: Types.ObjectId,
  role: TripRole,
): Promise<boolean> {
  const result = await TripModel.updateOne(
    {
      _id: tripId,
      'members.userId': { $ne: userId },
      [`members.${MAX_MEMBERS - 1}`]: { $exists: false },
    },
    { $push: { members: { userId, role, joinedAt: new Date() } } },
  );
  return result.modifiedCount === 1;
}

export async function setMemberRole(
  tripId: Types.ObjectId,
  userId: Types.ObjectId,
  role: TripRole,
): Promise<void> {
  await TripModel.updateOne(
    { _id: tripId, 'members.userId': userId },
    { $set: { 'members.$.role': role } },
  );
}

export async function pullMember(tripId: Types.ObjectId, userId: Types.ObjectId): Promise<void> {
  await TripModel.updateOne({ _id: tripId }, { $pull: { members: { userId } } });
}
