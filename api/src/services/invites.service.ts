import { createHash, randomBytes } from 'node:crypto';
import {
  INVITE_TTL_DAYS,
  type AcceptInviteResponse,
  type CountryCode,
  type CreatedInvite,
  type InvitePreview,
  type InviteRole,
  type InviteSummary,
} from '@travlog/shared';
import { HttpError } from '../errors.ts';
import type { InviteRecord } from '../models/invite.model.ts';
import type { TripRecord } from '../models/trip.model.ts';
import type { UserRecord } from '../models/user.model.ts';
import {
  countActiveInvites,
  findInviteByHash,
  insertInvite,
  listActiveInvites,
  revokeInviteById,
} from '../repositories/invite.repository.ts';
import { MAX_MEMBERS, addMemberIfAbsent } from '../repositories/membership.repository.ts';
import { findTripById } from '../repositories/trip.repository.ts';
import { findUsersByIds } from '../repositories/user.repository.ts';

export const MAX_ACTIVE_INVITES = 10;
const TTL_MS = INVITE_TTL_DAYS * 24 * 60 * 60 * 1000;

/** 32 random bytes = 256 bits: impossible to guess. 43 characters, safe in a URL. */
function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** We store only this hash. A fast hash is fine because the token is long and random. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const invalidInvite = () =>
  new HttpError(404, 'invite_invalid', 'This invite link has expired or was cancelled');

function toSummary(invite: InviteRecord): InviteSummary {
  return {
    id: invite._id.toString(),
    role: invite.role,
    expiresAt: invite.expiresAt.toISOString(),
    createdAt: invite.createdAt.toISOString(),
  };
}

export async function createInvite(
  trip: TripRecord,
  me: UserRecord,
  role: InviteRole,
  now = new Date(),
): Promise<CreatedInvite> {
  if ((await countActiveInvites(trip._id, now)) >= MAX_ACTIVE_INVITES) {
    throw new HttpError(409, 'too_many_invites', 'Cancel an old invite link first');
  }

  const token = newToken();
  const invite = await insertInvite({
    tripId: trip._id,
    tokenHash: hashToken(token),
    role,
    createdBy: me._id,
    expiresAt: new Date(now.getTime() + TTL_MS),
  });
  return { ...toSummary(invite), token };
}

export async function listInvites(trip: TripRecord, now = new Date()): Promise<InviteSummary[]> {
  return (await listActiveInvites(trip._id, now)).map(toSummary);
}

export async function revokeInvite(trip: TripRecord, inviteId: string, now = new Date()) {
  if (!(await revokeInviteById(trip._id, inviteId, now))) {
    throw new HttpError(404, 'invite_not_found');
  }
}

/** The invite and its trip, only if the link is still usable. Same "invalid" for every failure. */
async function findUsable(token: string, now: Date) {
  const invite = await findInviteByHash(hashToken(token));
  if (!invite || invite.revokedAt || invite.expiresAt <= now) throw invalidInvite();

  const trip = await findTripById(invite.tripId.toString());
  if (!trip) throw invalidInvite();
  return { invite, trip };
}

export async function previewInvite(
  token: string,
  me: UserRecord,
  now = new Date(),
): Promise<InvitePreview> {
  const { invite, trip } = await findUsable(token, now);
  const owner = trip.members.find((m) => m.role === 'owner');
  const [ownerUser] = owner ? await findUsersByIds([owner.userId]) : [];
  const mine = trip.members.find((m) => m.userId.equals(me._id));

  return {
    tripId: trip._id.toString(),
    tripName: trip.name,
    destination: trip.destination as CountryCode,
    startDate: trip.startDate,
    endDate: trip.endDate,
    ownerName: ownerUser?.name ?? 'Someone',
    role: invite.role,
    memberCount: trip.members.length,
    myRole: mine?.role ?? null,
  };
}

export async function acceptInvite(
  token: string,
  me: UserRecord,
  now = new Date(),
): Promise<AcceptInviteResponse> {
  const { invite, trip } = await findUsable(token, now);
  const tripId = trip._id.toString();

  // Already in the trip: keep the current role (an invite never up- or downgrades anyone)
  const existing = trip.members.find((m) => m.userId.equals(me._id));
  if (existing) return { tripId, role: existing.role };

  if (await addMemberIfAbsent(trip._id, me._id, invite.role)) {
    return { tripId, role: invite.role };
  }

  // Not added: either a parallel request just added us, or the trip is full
  const fresh = await findTripById(tripId);
  const member = fresh?.members.find((m) => m.userId.equals(me._id));
  if (member) return { tripId, role: member.role };
  if (!fresh) throw invalidInvite();
  throw new HttpError(409, 'trip_full', `A trip can have at most ${MAX_MEMBERS} people`);
}
