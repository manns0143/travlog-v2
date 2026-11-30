import mongoose from 'mongoose';

export interface RouteLineRecord {
  /** Hash of the points the line goes through */
  key: string;
  /** Google's encoded route, or null when Google couldn't route it */
  polyline: string | null;
  expiresAt: Date;
}

const routeLineSchema = new mongoose.Schema<RouteLineRecord>(
  {
    key: { type: String, required: true, unique: true },
    polyline: { type: String, default: null },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

// Google allows keeping route coordinates for at most 30 days: MongoDB deletes them on time
routeLineSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RouteLineModel = mongoose.model<RouteLineRecord>(
  'RouteLine',
  routeLineSchema,
  'routelines',
);
