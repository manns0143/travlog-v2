import type { Router } from 'express';
import type { CreatePinRequest, UpdatePinRequest } from '@travlog/shared';
import { tripEvents } from '../events/trip-events.ts';
import { getTrip, getTripRole, loadTrip, requireTripPermission } from '../middleware/load-trip.ts';
import { getUser } from '../middleware/load-user.ts';
import {
  createPin,
  deletePin,
  listTripPins,
  restorePin,
  updatePin,
} from '../services/pins.service.ts';
import { param } from '../utils/param.ts';
import { parseBody } from '../validation/parse.ts';
import { createPinSchema, updatePinSchema } from '../validation/pins.schema.ts';

/** Adds the shared-pin routes to the trips router (which already checked sign-in). */
export function registerPinRoutes(router: Router): void {
  router.get('/:tripId/pins', loadTrip, requireTripPermission('trip:view'), async (req, res) => {
    res.json(await listTripPins(getTrip(req)));
  });

  router.post(
    '/:tripId/pins',
    loadTrip,
    requireTripPermission('content:edit'),
    async (req, res) => {
      const body = parseBody(createPinSchema, req.body) as CreatePinRequest;
      const pin = await createPin(getTrip(req), getUser(req), body);
      tripEvents.publish(pin.tripId, getUser(req), { type: 'pin.upserted', pin });
      res.status(201).json(pin);
    },
  );

  // Who may edit or delete a particular pin is decided in the service (creator / owner rules)
  router.patch('/:tripId/pins/:pinId', loadTrip, async (req, res) => {
    const body = parseBody(updatePinSchema, req.body) as UpdatePinRequest;
    const pin = await updatePin(
      getTrip(req),
      getTripRole(req),
      getUser(req),
      param(req.params.pinId),
      body,
    );
    tripEvents.publish(pin.tripId, getUser(req), { type: 'pin.upserted', pin });
    res.json(pin);
  });

  router.delete('/:tripId/pins/:pinId', loadTrip, async (req, res) => {
    const pinId = param(req.params.pinId);
    const trip = getTrip(req);
    await deletePin(trip, getTripRole(req), getUser(req), pinId);
    tripEvents.publish(trip._id.toString(), getUser(req), { type: 'pin.deleted', pinId });
    res.status(204).end();
  });

  router.post('/:tripId/pins/:pinId/restore', loadTrip, async (req, res) => {
    const pin = await restorePin(
      getTrip(req),
      getTripRole(req),
      getUser(req),
      param(req.params.pinId),
    );
    tripEvents.publish(pin.tripId, getUser(req), { type: 'pin.upserted', pin });
    res.json(pin);
  });
}
