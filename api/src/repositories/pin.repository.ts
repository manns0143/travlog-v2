import type { Types } from 'mongoose';
import { PinModel, type PinRecord } from '../models/pin.model.ts';

const OBJECT_ID = /^[a-f\d]{24}$/i;

export function listPins(tripId: Types.ObjectId): Promise<PinRecord[]> {
  return PinModel.find({ tripId, deletedAt: null }).sort({ createdAt: 1 }).lean<PinRecord[]>();
}

/** A pin of this trip, including recently deleted ones (for Undo). */
export async function findPin(tripId: Types.ObjectId, pinId: string): Promise<PinRecord | null> {
  if (!OBJECT_ID.test(pinId)) return null;
  return PinModel.findOne({ _id: pinId, tripId }).lean<PinRecord>();
}

export function countPins(tripId: Types.ObjectId): Promise<number> {
  return PinModel.countDocuments({ tripId, deletedAt: null });
}

export async function insertPin(
  fields: Omit<PinRecord, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
): Promise<PinRecord> {
  const pin = await PinModel.create({ ...fields, deletedAt: null });
  return pin.toObject() as PinRecord;
}

export function updatePinById(
  tripId: Types.ObjectId,
  pinId: Types.ObjectId,
  changes: Record<string, unknown>,
): Promise<PinRecord | null> {
  return PinModel.findOneAndUpdate(
    { _id: pinId, tripId },
    { $set: changes },
    { returnDocument: 'after', runValidators: true },
  ).lean<PinRecord>();
}

export async function deletePinsOfTrip(tripId: Types.ObjectId): Promise<void> {
  await PinModel.deleteMany({ tripId });
}
