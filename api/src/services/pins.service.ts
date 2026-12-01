import type {
  CreatePinRequest,
  LatLng,
  Pin,
  PinCategory,
  TripRole,
  UpdatePinRequest,
} from '@travlog/shared';
import { can } from '../auth/permissions.ts';
import { HttpError } from '../errors.ts';
import type { PinRecord } from '../models/pin.model.ts';
import type { TripRecord } from '../models/trip.model.ts';
import type { UserRecord } from '../models/user.model.ts';
import {
  countPins,
  findPin,
  insertPin,
  listPins,
  updatePinById,
} from '../repositories/pin.repository.ts';

export const MAX_PINS = 500;
/** How long Undo works after deleting a pin. */
export const RESTORE_WINDOW_MS = 60 * 60 * 1000;

const toGeo = ({ lat, lng }: LatLng) => ({
  type: 'Point' as const,
  coordinates: [lng, lat] as [number, number],
});

export function toPin(p: PinRecord): Pin {
  const [lng, lat] = p.location.coordinates;
  return {
    id: p._id.toString(),
    tripId: p.tripId.toString(),
    name: p.name,
    note: p.note,
    category: p.category as PinCategory,
    placeId: p.placeId,
    address: p.address,
    location: { lat, lng },
    createdBy: p.createdBy.toString(),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

/**
 * v1's rule: only the person who added a pin may change it (and only while they can still edit the trip).
 * The trip's owner may also DELETE any pin, to tidy up, but never edit someone else's.
 */
function assertMayChange(
  pin: PinRecord,
  me: UserRecord,
  myRole: TripRole,
  action: 'edit' | 'delete',
) {
  const isCreator = pin.createdBy.equals(me._id) && can(myRole, 'content:edit');
  const ownerTidying = action === 'delete' && myRole === 'owner';
  if (!isCreator && !ownerTidying) {
    throw new HttpError(403, 'not_your_pin', 'Only the person who added this pin can change it');
  }
}

async function findOrThrow(
  trip: TripRecord,
  pinId: string,
  includeDeleted = false,
): Promise<PinRecord> {
  const pin = await findPin(trip._id, pinId);
  if (!pin || (!includeDeleted && pin.deletedAt)) throw new HttpError(404, 'pin_not_found');
  return pin;
}

export async function listTripPins(trip: TripRecord): Promise<Pin[]> {
  return (await listPins(trip._id)).map(toPin);
}

export async function createPin(
  trip: TripRecord,
  me: UserRecord,
  input: CreatePinRequest,
): Promise<Pin> {
  if ((await countPins(trip._id)) >= MAX_PINS) {
    throw new HttpError(409, 'too_many_pins', `A trip can have at most ${MAX_PINS} pins`);
  }
  const pin = await insertPin({
    tripId: trip._id,
    name: input.name,
    note: input.note ?? null,
    category: input.category ?? 'sight',
    placeId: input.placeId ?? null,
    address: input.address ?? null,
    location: toGeo(input.location),
    createdBy: me._id,
  });
  return toPin(pin);
}

export async function updatePin(
  trip: TripRecord,
  myRole: TripRole,
  me: UserRecord,
  pinId: string,
  changes: UpdatePinRequest,
): Promise<Pin> {
  const pin = await findOrThrow(trip, pinId);
  assertMayChange(pin, me, myRole, 'edit');
  const updated = await updatePinById(trip._id, pin._id, { ...changes });
  if (!updated) throw new HttpError(404, 'pin_not_found');
  return toPin(updated);
}

/** Soft delete: the pin vanishes for everyone, but Undo can bring it back for an hour. */
export async function deletePin(
  trip: TripRecord,
  myRole: TripRole,
  me: UserRecord,
  pinId: string,
): Promise<void> {
  const pin = await findOrThrow(trip, pinId);
  assertMayChange(pin, me, myRole, 'delete');
  await updatePinById(trip._id, pin._id, { deletedAt: new Date() });
}

export async function restorePin(
  trip: TripRecord,
  myRole: TripRole,
  me: UserRecord,
  pinId: string,
  now = new Date(),
): Promise<Pin> {
  const pin = await findOrThrow(trip, pinId, true);
  assertMayChange(pin, me, myRole, 'delete');
  if (!pin.deletedAt) return toPin(pin); // already back: nothing to do
  if (now.getTime() - pin.deletedAt.getTime() > RESTORE_WINDOW_MS) {
    throw new HttpError(410, 'restore_expired', 'It’s too late to undo this delete');
  }
  const restored = await updatePinById(trip._id, pin._id, { deletedAt: null });
  if (!restored) throw new HttpError(404, 'pin_not_found');
  return toPin(restored);
}
