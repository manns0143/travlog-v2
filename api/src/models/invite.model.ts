import mongoose, { type Types } from 'mongoose';
import type { InviteRole } from '@travlog/shared';

export interface InviteRecord {
  _id: Types.ObjectId;
  tripId: Types.ObjectId;
  tokenHash: string;
  role: InviteRole;
  createdBy: Types.ObjectId;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const inviteSchema = new mongoose.Schema<InviteRecord>(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    // SHA-256 of the token. The token itself is never stored,
    // so a database leak can't be used to join anyone's trip.
    tokenHash: { type: String, required: true, unique: true },
    role: { type: String, enum: ['editor', 'viewer'], required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// MongoDB deletes invites by itself once expired (it checks about once a minute,
// so the code also checks expiry on every use).
inviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const InviteModel = mongoose.model<InviteRecord>('Invite', inviteSchema);
