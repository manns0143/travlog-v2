import mongoose, { type Types } from 'mongoose';
import { TRIP_ROLES, type TripRole } from '@travlog/shared';

export interface MemberRecord {
  userId: Types.ObjectId;
  role: TripRole;
  joinedAt: Date;
}

export interface TripRecord {
  _id: Types.ObjectId;
  name: string;
  origin: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  members: MemberRecord[];
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const COUNTRY = /^[A-Z]{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const memberSchema = new mongoose.Schema<MemberRecord>(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: [...TRIP_ROLES], required: true },
    joinedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const tripSchema = new mongoose.Schema<TripRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    origin: { type: String, required: true, match: COUNTRY },
    destination: { type: String, required: true, match: COUNTRY },
    // Calendar dates as 'YYYY-MM-DD' strings: no time zone, so no off-by-one-day bugs
    startDate: { type: String, default: null, match: DATE },
    endDate: { type: String, default: null, match: DATE },
    members: {
      type: [memberSchema],
      validate: {
        validator: (members: MemberRecord[]) =>
          members.filter((m) => m.role === 'owner').length === 1,
        message: 'A trip must have exactly one owner',
      },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

// Powers "all trips I'm a member of"
tripSchema.index({ 'members.userId': 1 });

export const TripModel = mongoose.model<TripRecord>('Trip', tripSchema);
