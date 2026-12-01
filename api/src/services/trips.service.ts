import {
  countryName,
  type CountryCode,
  type CreateTripRequest,
  type Trip,
  type TripRole,
  type TripSummary,
  type UpdateTripRequest,
} from '@travlog/shared';
import { HttpError } from '../errors.ts';
import type { TripRecord } from '../models/trip.model.ts';
import type { UserRecord } from '../models/user.model.ts';
import { deleteStopsOfTrip, shiftStopDates } from '../repositories/stop.repository.ts';
import { deletePinsOfTrip } from '../repositories/pin.repository.ts';
import { deleteNotesOfTrip } from '../repositories/note.repository.ts';
import {
  deleteTripById,
  findTripsForUser,
  insertTrip,
  updateTripById,
} from '../repositories/trip.repository.ts';
import { findUsersByIds } from '../repositories/user.repository.ts';
import { dateRangeProblem } from '../validation/trips.schema.ts';
import { planReschedule } from './stops.service.ts';

function roleOf(trip: TripRecord, user: UserRecord): TripRole {
  const member = trip.members.find((m) => m.userId.equals(user._id));
  if (!member) throw new Error('user is not a member of this trip');
  return member.role;
}

function toSummary(trip: TripRecord, myRole: TripRole): TripSummary {
  return {
    id: trip._id.toString(),
    name: trip.name,
    origin: trip.origin as CountryCode,
    destination: trip.destination as CountryCode,
    startDate: trip.startDate,
    endDate: trip.endDate,
    myRole,
    memberCount: trip.members.length,
  };
}

/** The full trip, with each member's current name and photo. */
export async function toTrip(trip: TripRecord, myRole: TripRole): Promise<Trip> {
  const users = await findUsersByIds(trip.members.map((m) => m.userId));
  const byId = new Map(users.map((u) => [u._id.toString(), u]));
  const { memberCount: _memberCount, ...summary } = toSummary(trip, myRole);

  return {
    ...summary,
    members: trip.members.map((m) => {
      const user = byId.get(m.userId.toString());
      return {
        userId: m.userId.toString(),
        name: user?.name ?? 'Former member',
        photoUrl: user?.photoUrl ?? null,
        role: m.role,
        joinedAt: m.joinedAt.toISOString(),
      };
    }),
    createdAt: trip.createdAt.toISOString(),
    updatedAt: trip.updatedAt.toISOString(),
  };
}

export async function listMyTrips(user: UserRecord): Promise<TripSummary[]> {
  const trips = await findTripsForUser(user._id);
  return trips.map((trip) => toSummary(trip, roleOf(trip, user)));
}

export async function createTrip(user: UserRecord, input: CreateTripRequest): Promise<Trip> {
  const origin = input.origin ?? user.homeCountry;
  if (!origin) {
    throw new HttpError(400, 'home_country_required', 'Set your home country first');
  }

  const trip = await insertTrip({
    name: input.name ?? `Trip to ${countryName(input.destination)}`,
    origin,
    destination: input.destination,
    startDate: input.startDate ?? null,
    endDate: input.endDate ?? null,
    ownerId: user._id,
  });
  return toTrip(trip, 'owner');
}

export async function updateTrip(
  trip: TripRecord,
  myRole: TripRole,
  changes: UpdateTripRequest,
): Promise<Trip> {
  // Check the dates as they will be AFTER the change, not just the fields that were sent
  const startDate = changes.startDate !== undefined ? changes.startDate : trip.startDate;
  const endDate = changes.endDate !== undefined ? changes.endDate : trip.endDate;
  const problem = dateRangeProblem(startDate, endDate);
  if (problem) throw new HttpError(400, 'invalid_dates', problem);

  // Decide what happens to the itinerary BEFORE writing anything (may refuse with 409)
  const datesChanged = startDate !== trip.startDate || endDate !== trip.endDate;
  const shiftDays = datesChanged ? await planReschedule(trip, startDate, endDate) : 0;

  const updated = await updateTripById(trip._id, changes);
  if (!updated) throw new HttpError(404, 'trip_not_found');

  // Not in one transaction: if this step failed, the trip would have new dates and old stop
  // dates. Rare, and fixable by editing; a transaction is on the Phase 4 list.
  if (shiftDays !== 0) await shiftStopDates(trip._id, shiftDays);

  return toTrip(updated, myRole);
}

export async function deleteTrip(trip: TripRecord): Promise<void> {
  await deleteTripById(trip._id);
  await deleteStopsOfTrip(trip._id);
  await deletePinsOfTrip(trip._id);
  await deleteNotesOfTrip(trip._id);
}
