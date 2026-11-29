import type { Request, RequestHandler } from 'express';
import type { TripRole } from '@travlog/shared';
import { can, type TripAction } from '../auth/permissions.ts';
import { HttpError } from '../errors.ts';
import type { TripRecord } from '../models/trip.model.ts';
import { findTripById } from '../repositories/trip.repository.ts';
import { getUser } from './load-user.ts';

const OBJECT_ID = /^[a-f\d]{24}$/i;

/**
 * Loads the trip in the URL and the caller's role in it.
 * "Doesn't exist" and "not a member" get the SAME 404, so outsiders can't probe trip ids.
 */
export const loadTrip: RequestHandler = async (req, _res, next) => {
  const tripId = req.params['tripId'];
  const user = getUser(req);

  const trip =
    typeof tripId === 'string' && OBJECT_ID.test(tripId) ? await findTripById(tripId) : null;
  const member = trip?.members.find((m) => m.userId.equals(user._id));
  if (!trip || !member) throw new HttpError(404, 'trip_not_found');

  req.trip = trip;
  req.tripRole = member.role;
  next();
};

/** After loadTrip: 403 unless the caller's role allows this action. */
export function requireTripPermission(action: TripAction): RequestHandler {
  return (req, _res, next) => {
    if (!can(req.tripRole, action)) throw new HttpError(403, 'forbidden');
    next();
  };
}

export function getTrip(req: Request): TripRecord {
  if (!req.trip) throw new Error('loadTrip must run before this handler');
  return req.trip;
}

export function getTripRole(req: Request): TripRole {
  if (!req.tripRole) throw new Error('loadTrip must run before this handler');
  return req.tripRole;
}
