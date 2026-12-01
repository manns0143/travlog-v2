import mongoose, { type Types } from 'mongoose';
import { PIN_CATEGORIES } from '@travlog/shared';

export interface PinRecord {
  _id: Types.ObjectId;
  tripId: Types.ObjectId;
  name: string;
  note: string | null;
  category: string;
  placeId: string | null;
  address: string | null;
  /** GeoJSON: coordinates are [longitude, latitude] */
  location: { type: 'Point'; coordinates: [number, number] };
  createdBy: Types.ObjectId;
  /** Set when deleted; Undo clears it. Deleted pins are removed for good after a day. */
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const pinSchema = new mongoose.Schema<PinRecord>(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    note: { type: String, default: null, maxlength: 500 },
    category: { type: String, enum: [...PIN_CATEGORIES], required: true },
    placeId: { type: String, default: null },
    address: { type: String, default: null, maxlength: 300 },
    location: {
      type: { type: String, enum: ['Point'], required: true },
      coordinates: { type: [Number], required: true },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

pinSchema.index({ tripId: 1, deletedAt: 1 });
pinSchema.index({ location: '2dsphere' });
// Soft-deleted pins disappear for good a day later (pins with deletedAt = null are never touched)
pinSchema.index({ deletedAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export const PinModel = mongoose.model<PinRecord>('Pin', pinSchema);
