import type { Types } from 'mongoose';
import { TripModel, type TripRecord } from '../models/trip.model.ts';

export type TripChanges = Partial<
  Pick<TripRecord, 'name' | 'origin' | 'destination' | 'startDate' | 'endDate'>
>;

export function findTripById(id: string): Promise<TripRecord | null> {
  return TripModel.findById(id).lean<TripRecord>();
}

/** Every trip this user is a member of. Newest start first; trips without dates last. */
export function findTripsForUser(userId: Types.ObjectId): Promise<TripRecord[]> {
  return TripModel.find({ 'members.userId': userId })
    .sort({ startDate: -1, createdAt: -1 })
    .lean<TripRecord[]>();
}

export async function insertTrip(input: {
  name: string;
  origin: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  ownerId: Types.ObjectId;
}): Promise<TripRecord> {
  const { ownerId, ...fields } = input;
  const trip = await TripModel.create({
    ...fields,
    members: [{ userId: ownerId, role: 'owner' }],
    createdBy: ownerId,
  });
  return trip.toObject() as TripRecord;
}

export function updateTripById(
  id: Types.ObjectId,
  changes: TripChanges,
): Promise<TripRecord | null> {
  return TripModel.findByIdAndUpdate(
    id,
    { $set: changes },
    { returnDocument: 'after', runValidators: true },
  ).lean<TripRecord>();
}

export async function deleteTripById(id: Types.ObjectId): Promise<void> {
  await TripModel.deleteOne({ _id: id });
}
