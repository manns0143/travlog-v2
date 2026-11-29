import mongoose from 'mongoose';

export interface UsageRecord {
  /** 'user:<id>' for a person's daily count, 'global' for everyone's monthly count */
  scope: string;
  kind: string;
  /** 'YYYY-MM-DD' (daily) or 'YYYY-MM' (monthly), in UTC */
  period: string;
  n: number;
  expiresAt: Date;
}

const usageSchema = new mongoose.Schema<UsageRecord>(
  {
    scope: { type: String, required: true },
    kind: { type: String, required: true },
    period: { type: String, required: true },
    // no default: the first increment creates it as 1
    n: { type: Number },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

// One counter per (who, what, when). Also what makes concurrent first requests safe.
usageSchema.index({ scope: 1, kind: 1, period: 1 }, { unique: true });

// Old counters delete themselves
usageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const UsageModel = mongoose.model<UsageRecord>('Usage', usageSchema, 'usage');
