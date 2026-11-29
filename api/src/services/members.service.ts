import type { InviteRole, Trip, TripRole } from '@travlog/shared';
import { can } from '../auth/permissions.ts';
import { HttpError } from '../errors.ts';
import type { MemberRecord, TripRecord } from '../models/trip.model.ts';
import type { UserRecord } from '../models/user.model.ts';
import { pullMember, setMemberRole } from '../repositories/membership.repository.ts';
import { findTripById } from '../repositories/trip.repository.ts';
import { toTrip } from './trips.service.ts';

function findMember(trip: TripRecord, userId: string): MemberRecord {
  const member = trip.members.find((m) => m.userId.toString() === userId);
  if (!member) throw new HttpError(404, 'member_not_found');
  return member;
}

/** Owner only (checked by the route). The owner's own role can't be changed. */
export async function changeMemberRole(
  trip: TripRecord,
  myRole: TripRole,
  userId: string,
  role: InviteRole,
): Promise<Trip> {
  const member = findMember(trip, userId);
  if (member.role === 'owner') {
    throw new HttpError(400, 'cannot_change_owner', 'The owner’s role can’t be changed');
  }

  await setMemberRole(trip._id, member.userId, role);
  const updated = await findTripById(trip._id.toString());
  if (!updated) throw new HttpError(404, 'trip_not_found');
  return toTrip(updated, myRole);
}

/** Removing yourself = leaving (editors, viewers). Removing others = owner only. */
export async function removeMember(
  trip: TripRecord,
  myRole: TripRole,
  me: UserRecord,
  userId: string,
): Promise<void> {
  const leaving = me._id.toString() === userId;
  if (leaving && myRole === 'owner') {
    throw new HttpError(
      400,
      'owner_cannot_leave',
      'The owner can’t leave. Delete the trip instead',
    );
  }
  if (!can(myRole, leaving ? 'trip:leave' : 'members:manage')) {
    throw new HttpError(403, 'forbidden');
  }

  const member = findMember(trip, userId);
  if (member.role === 'owner') {
    throw new HttpError(400, 'cannot_remove_owner', 'The owner can’t be removed');
  }
  await pullMember(trip._id, member.userId);
}
