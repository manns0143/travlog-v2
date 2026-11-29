import type { Types } from 'mongoose';
import { StopModel, type StopRecord } from '../models/stop.model.ts';

export function listStops(tripId: Types.ObjectId): Promise<StopRecord[]> {
  return StopModel.find({ tripId }).sort({ date: 1, order: 1, createdAt: 1 }).lean<StopRecord[]>();
}

export function findStop(tripId: Types.ObjectId, stopId: string): Promise<StopRecord | null> {
  return StopModel.findOne({ _id: stopId, tripId }).lean<StopRecord>();
}

export function countStops(tripId: Types.ObjectId): Promise<number> {
  return StopModel.countDocuments({ tripId });
}

/** The next free position at the end of a day. */
export async function nextOrder(tripId: Types.ObjectId, date: string | null): Promise<number> {
  const last = await StopModel.findOne({ tripId, date })
    .sort({ order: -1 })
    .select({ order: 1 })
    .lean<{ order: number }>();
  return (last?.order ?? -1) + 1;
}

export async function insertStop(fields: Omit<StopRecord, '_id' | 'createdAt' | 'updatedAt'>) {
  const stop = await StopModel.create(fields);
  return stop.toObject() as StopRecord;
}

export function updateStopById(
  tripId: Types.ObjectId,
  stopId: Types.ObjectId,
  changes: Record<string, unknown>,
): Promise<StopRecord | null> {
  return StopModel.findOneAndUpdate(
    { _id: stopId, tripId },
    { $set: changes },
    { returnDocument: 'after', runValidators: true },
  ).lean<StopRecord>();
}

export async function deleteStopById(
  tripId: Types.ObjectId,
  stopId: Types.ObjectId,
): Promise<void> {
  await StopModel.deleteOne({ _id: stopId, tripId });
}

export async function deleteStopsOfTrip(tripId: Types.ObjectId): Promise<void> {
  await StopModel.deleteMany({ tripId });
}

/** Ids of the stops on one day. */
export async function stopIdsOnDay(tripId: Types.ObjectId, date: string | null): Promise<string[]> {
  const stops = await StopModel.find({ tripId, date }, { _id: 1 }).lean<
    { _id: Types.ObjectId }[]
  >();
  return stops.map((s) => s._id.toString());
}

export async function setDayOrder(tripId: Types.ObjectId, stopIds: string[]): Promise<void> {
  if (stopIds.length === 0) return;
  await StopModel.bulkWrite(
    stopIds.map((id, index) => ({
      updateOne: { filter: { _id: id, tripId }, update: { $set: { order: index } } },
    })),
  );
}

/** Dates that have at least one stop. */
export function scheduledDates(tripId: Types.ObjectId): Promise<string[]> {
  return StopModel.distinct('date', { tripId, date: { $ne: null } });
}

/**
 * Moves every scheduled stop by N days in ONE server-side update,
 * so no stop can land on a date another one hasn't left yet.
 */
export async function shiftStopDates(tripId: Types.ObjectId, days: number): Promise<void> {
  await StopModel.collection.updateMany({ tripId, date: { $type: 'string' } }, [
    {
      $set: {
        date: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: {
              $dateAdd: {
                startDate: { $dateFromString: { dateString: '$date', format: '%Y-%m-%d' } },
                unit: 'day',
                amount: days,
              },
            },
          },
        },
      },
    },
  ]);
}
