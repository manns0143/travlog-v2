import {
  tripDayCount,
  type CreateStopRequest,
  type FlightInfo,
  type LatLng,
  type LegMode,
  type ReorderStopsRequest,
  type Stop,
  type StopKind,
  type UpdateStopRequest,
} from '@travlog/shared';
import { HttpError } from '../errors.ts';
import type { StopRecord } from '../models/stop.model.ts';
import type { TripRecord } from '../models/trip.model.ts';
import type { UserRecord } from '../models/user.model.ts';
import {
  countStops,
  deleteStopById,
  findStop,
  insertStop,
  listStops,
  nextOrder,
  scheduledDates,
  setDayOrder,
  stopIdsOnDay,
  updateStopById,
} from '../repositories/stop.repository.ts';

export const MAX_STOPS = 300;
const OBJECT_ID = /^[a-f\d]{24}$/i;

const toGeo = ({ lat, lng }: LatLng) => ({
  type: 'Point' as const,
  coordinates: [lng, lat] as [number, number],
});

function toFlight(input: Partial<FlightInfo> | null | undefined): FlightInfo | null {
  if (!input) return null;
  return {
    number: input.number ?? null,
    departs: input.departs ?? null,
    arrives: input.arrives ?? null,
  };
}

export function toStop(s: StopRecord): Stop {
  const [lng, lat] = s.location.coordinates;
  return {
    id: s._id.toString(),
    tripId: s.tripId.toString(),
    date: s.date,
    order: s.order,
    name: s.name,
    placeId: s.placeId,
    address: s.address,
    location: { lat, lng },
    kind: s.kind as StopKind,
    arriveBy: s.arriveBy as LegMode | null,
    time: s.time,
    flight: s.flight ? toFlight(s.flight) : null,
    note: s.note,
    createdBy: s.createdBy.toString(),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

/** A stop's date must be one of the trip's days (or null = not scheduled yet). */
function assertDateFits(trip: TripRecord, date: string | null): void {
  if (date === null) return;
  if (!trip.startDate || !trip.endDate) {
    throw new HttpError(400, 'trip_has_no_dates', 'Add dates to the trip before scheduling stops');
  }
  if (date < trip.startDate || date > trip.endDate) {
    throw new HttpError(400, 'date_outside_trip', 'That day isn’t part of this trip');
  }
}

async function findOrThrow(trip: TripRecord, stopId: string): Promise<StopRecord> {
  const stop = OBJECT_ID.test(stopId) ? await findStop(trip._id, stopId) : null;
  if (!stop) throw new HttpError(404, 'stop_not_found');
  return stop;
}

export async function listTripStops(trip: TripRecord): Promise<Stop[]> {
  return (await listStops(trip._id)).map(toStop);
}

export async function createStop(
  trip: TripRecord,
  me: UserRecord,
  input: CreateStopRequest,
): Promise<Stop> {
  if ((await countStops(trip._id)) >= MAX_STOPS) {
    throw new HttpError(409, 'too_many_stops', `A trip can have at most ${MAX_STOPS} stops`);
  }
  const date = input.date ?? null;
  assertDateFits(trip, date);
  const arriveBy = input.arriveBy ?? null;

  const stop = await insertStop({
    tripId: trip._id,
    date,
    order: await nextOrder(trip._id, date),
    name: input.name,
    placeId: input.placeId ?? null,
    address: input.address ?? null,
    location: toGeo(input.location),
    kind: input.kind ?? 'destination',
    arriveBy,
    time: input.time ?? null,
    // flight details only make sense for a flight leg
    flight: arriveBy === 'flight' ? toFlight(input.flight) : null,
    note: input.note ?? null,
    createdBy: me._id,
  });
  return toStop(stop);
}

export async function updateStop(
  trip: TripRecord,
  stopId: string,
  patch: UpdateStopRequest,
): Promise<Stop> {
  const existing = await findOrThrow(trip, stopId);
  const changes: Record<string, unknown> = {};

  for (const key of ['name', 'placeId', 'address', 'kind', 'time', 'note'] as const) {
    if (patch[key] !== undefined) changes[key] = patch[key];
  }
  if (patch.location) changes['location'] = toGeo(patch.location);

  if (patch.date !== undefined && patch.date !== existing.date) {
    assertDateFits(trip, patch.date);
    changes['date'] = patch.date;
    changes['order'] = await nextOrder(trip._id, patch.date); // moved: goes to the end of that day
  }

  const arriveBy = patch.arriveBy !== undefined ? patch.arriveBy : existing.arriveBy;
  if (patch.arriveBy !== undefined) changes['arriveBy'] = patch.arriveBy;
  if (arriveBy !== 'flight') {
    if (existing.flight) changes['flight'] = null; // no longer a flight: drop flight details
  } else if (patch.flight !== undefined) {
    changes['flight'] = toFlight(patch.flight);
  }

  const updated = await updateStopById(trip._id, existing._id, changes);
  if (!updated) throw new HttpError(404, 'stop_not_found');
  return toStop(updated);
}

export async function deleteStop(trip: TripRecord, stopId: string): Promise<void> {
  const stop = await findOrThrow(trip, stopId);
  await deleteStopById(trip._id, stop._id);
}

/** The new order must contain EXACTLY the stops on that day, or someone changed it meanwhile. */
export async function reorderStops(
  trip: TripRecord,
  { date, stopIds }: ReorderStopsRequest,
): Promise<void> {
  const current = await stopIdsOnDay(trip._id, date);
  const sameSet =
    current.length === stopIds.length &&
    new Set(stopIds).size === stopIds.length &&
    stopIds.every((id) => current.includes(id));
  if (!sameSet) {
    throw new HttpError(
      409,
      'order_mismatch',
      'The day changed while you were editing. Refresh and try again.',
    );
  }
  await setDayOrder(trip._id, stopIds);
}

/**
 * Called BEFORE a trip's dates change. Returns how many days to shift the stops by (0 = none),
 * or throws if the change would leave scheduled stops outside the trip.
 */
export async function planReschedule(
  trip: TripRecord,
  newStart: string | null,
  newEnd: string | null,
): Promise<number> {
  const dates = await scheduledDates(trip._id);
  if (dates.length === 0) return 0;

  if (!newStart || !newEnd) {
    throw new HttpError(
      409,
      'trip_has_scheduled_stops',
      'Some stops are scheduled on days. Unschedule them before removing the trip’s dates.',
    );
  }

  // Same length, new start: the trip has moved, so move the plan with it
  if (
    trip.startDate &&
    trip.endDate &&
    trip.startDate !== newStart &&
    tripDayCount(trip.startDate, trip.endDate) === tripDayCount(newStart, newEnd)
  ) {
    return tripDayCount(trip.startDate, newStart) - 1;
  }

  const outside = dates.filter((d) => d < newStart || d > newEnd).sort();
  if (outside.length > 0) {
    throw new HttpError(
      409,
      'stops_outside_dates',
      `Some stops are on days outside the new dates (${outside.join(', ')}). Move them first.`,
    );
  }
  return 0;
}
