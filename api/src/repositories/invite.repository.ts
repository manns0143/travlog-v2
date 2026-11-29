import type { Types } from 'mongoose';
import type { InviteRole } from '@travlog/shared';
import { InviteModel, type InviteRecord } from '../models/invite.model.ts';

const OBJECT_ID = /^[a-f\d]{24}$/i;

function activeFilter(tripId: Types.ObjectId, now: Date) {
  return { tripId, revokedAt: null, expiresAt: { $gt: now } };
}

export async function insertInvite(input: {
  tripId: Types.ObjectId;
  tokenHash: string;
  role: InviteRole;
  createdBy: Types.ObjectId;
  expiresAt: Date;
}): Promise<InviteRecord> {
  const invite = await InviteModel.create(input);
  return invite.toObject() as InviteRecord;
}

export function countActiveInvites(tripId: Types.ObjectId, now: Date): Promise<number> {
  return InviteModel.countDocuments(activeFilter(tripId, now));
}

export function listActiveInvites(tripId: Types.ObjectId, now: Date): Promise<InviteRecord[]> {
  return InviteModel.find(activeFilter(tripId, now)).sort({ createdAt: -1 }).lean<InviteRecord[]>();
}

export function findInviteByHash(tokenHash: string): Promise<InviteRecord | null> {
  return InviteModel.findOne({ tokenHash }).lean<InviteRecord>();
}

/** Cancels a link of THIS trip. False if there's no such active link. */
export async function revokeInviteById(
  tripId: Types.ObjectId,
  inviteId: string,
  now: Date,
): Promise<boolean> {
  if (!OBJECT_ID.test(inviteId)) return false;
  const result = await InviteModel.updateOne(
    { _id: inviteId, tripId, revokedAt: null },
    { $set: { revokedAt: now } },
  );
  return result.matchedCount === 1;
}
