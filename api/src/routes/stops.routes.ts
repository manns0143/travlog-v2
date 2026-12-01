import type { Router } from 'express';
import type { CreateStopRequest, UpdateStopRequest } from '@travlog/shared';
import { tripEvents } from '../events/trip-events.ts';
import { getTrip, loadTrip, requireTripPermission } from '../middleware/load-trip.ts';
import { getUser } from '../middleware/load-user.ts';
import {
  createStop,
  deleteStop,
  listTripStops,
  reorderStops,
  updateStop,
} from '../services/stops.service.ts';
import { param } from '../utils/param.ts';
import { parseBody } from '../validation/parse.ts';
import {
  createStopSchema,
  reorderStopsSchema,
  updateStopSchema,
} from '../validation/stops.schema.ts';

/** Adds the itinerary routes to the trips router (which already checked sign-in). */
export function registerStopRoutes(router: Router): void {
  router.get('/:tripId/stops', loadTrip, requireTripPermission('trip:view'), async (req, res) => {
    res.json(await listTripStops(getTrip(req)));
  });

  router.post(
    '/:tripId/stops',
    loadTrip,
    requireTripPermission('content:edit'),
    async (req, res) => {
      const body = parseBody(createStopSchema, req.body) as CreateStopRequest;
      const stop = await createStop(getTrip(req), getUser(req), body);
      tripEvents.publish(stop.tripId, getUser(req), { type: 'stop.upserted', stop });
      res.status(201).json(stop);
    },
  );

  router.put(
    '/:tripId/stops/order',
    loadTrip,
    requireTripPermission('content:edit'),
    async (req, res) => {
      const body = parseBody(reorderStopsSchema, req.body);
      const trip = getTrip(req);
      await reorderStops(trip, body);
      const stops = await listTripStops(trip);
      tripEvents.publish(trip._id.toString(), getUser(req), { type: 'stops.replaced', stops });
      res.json(stops);
    },
  );

  router.patch(
    '/:tripId/stops/:stopId',
    loadTrip,
    requireTripPermission('content:edit'),
    async (req, res) => {
      const body = parseBody(updateStopSchema, req.body) as UpdateStopRequest;
      const stop = await updateStop(getTrip(req), param(req.params.stopId), body);
      tripEvents.publish(stop.tripId, getUser(req), { type: 'stop.upserted', stop });
      res.json(stop);
    },
  );

  router.delete(
    '/:tripId/stops/:stopId',
    loadTrip,
    requireTripPermission('content:edit'),
    async (req, res) => {
      const stopId = param(req.params.stopId);
      const trip = getTrip(req);
      await deleteStop(trip, stopId);
      tripEvents.publish(trip._id.toString(), getUser(req), { type: 'stop.deleted', stopId });
      res.status(204).end();
    },
  );
}
