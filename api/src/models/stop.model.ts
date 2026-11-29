import mongoose, { type Types } from 'mongoose';
import { LEG_MODES, STOP_KINDS } from '@travlog/shared';

export interface StopRecord {
  _id: Types.ObjectId;
  tripId: Types.ObjectId;
  date: string | null;
  order: number;
  name: string;
  placeId: string | null;
  address: string | null;
  /** GeoJSON: coordinates are [longitude, latitude], in that order */
  location: { type: 'Point'; coordinates: [number, number] };
  kind: string;
  arriveBy: string | null;
  time: string | null;
  flight: { number: string | null; departs: string | null; arrives: string | null } | null;
  note: string | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const flightSchema = new mongoose.Schema(
  {
    number: { type: String, default: null },
    departs: { type: String, default: null },
    arrives: { type: String, default: null },
  },
  { _id: false },
);

const stopSchema = new mongoose.Schema<StopRecord>(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
    date: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    order: { type: Number, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    placeId: { type: String, default: null },
    address: { type: String, default: null, maxlength: 300 },
    location: {
      type: { type: String, enum: ['Point'], required: true },
      coordinates: { type: [Number], required: true },
    },
    kind: { type: String, enum: [...STOP_KINDS], required: true },
    arriveBy: { type: String, enum: [...LEG_MODES, null], default: null },
    time: { type: String, default: null },
    flight: { type: flightSchema, default: null },
    note: { type: String, default: null, maxlength: 500 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

// A trip's itinerary, day by day, in order
stopSchema.index({ tripId: 1, date: 1, order: 1 });
// Geo index: lets us ask "which stops are near here?"
stopSchema.index({ location: '2dsphere' });

export const StopModel = mongoose.model<StopRecord>('Stop', stopSchema);
