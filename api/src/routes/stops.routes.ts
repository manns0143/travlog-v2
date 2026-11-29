import { param } from '../utils/param.ts';
import type { Router } from 'express';
import type { CreateStopRequest, UpdateStopRequest } from '@travlog/shared';
import { getTrip, loadTrip, requireTripPermission } from '../middleware/load-trip.ts';
import { getUser } from '../middleware/load-user.ts';
import {
  createStop,
  deleteStop,
  listTripStops,
  reorderStops,
  updateStop,
} from '../services/stops.service.ts';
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
      res.status(201).json(await createStop(getTrip(req), getUser(req), body));
    },
  );

  router.put(
    '/:tripId/stops/order',
    loadTrip,
    requireTripPermission('content:edit'),
    async (req, res) => {
      const body = parseBody(reorderStopsSchema, req.body);
      await reorderStops(getTrip(req), body);
      res.json(await listTripStops(getTrip(req)));
    },
  );

  router.patch(
    '/:tripId/stops/:stopId',
    loadTrip,
    requireTripPermission('content:edit'),
    async (req, res) => {
      const body = parseBody(updateStopSchema, req.body) as UpdateStopRequest;
      res.json(await updateStop(getTrip(req), param(req.params.stopId), body));
    },
  );

  router.delete(
    '/:tripId/stops/:stopId',
    loadTrip,
    requireTripPermission('content:edit'),
    async (req, res) => {
      await deleteStop(getTrip(req), param(req.params.stopId));
      res.status(204).end();
    },
  );
}
