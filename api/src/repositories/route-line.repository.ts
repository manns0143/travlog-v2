import { RouteLineModel, type RouteLineRecord } from '../models/route-line.model.ts';

/** A cached line that hasn't expired yet (TTL cleanup can lag by a minute, so check the date too). */
export function findRouteLine(key: string): Promise<RouteLineRecord | null> {
  return RouteLineModel.findOne({ key, expiresAt: { $gt: new Date() } }).lean<RouteLineRecord>();
}

export async function saveRouteLine(
  key: string,
  polyline: string | null,
  expiresAt: Date,
): Promise<void> {
  await RouteLineModel.updateOne({ key }, { $set: { polyline, expiresAt } }, { upsert: true });
}
