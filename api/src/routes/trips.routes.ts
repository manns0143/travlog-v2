import express, { type Router } from 'express';
import type { CreateTripRequest, UpdateTripRequest } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { tripEvents } from '../events/trip-events.ts';
import { getTrip, getTripRole, loadTrip, requireTripPermission } from '../middleware/load-trip.ts';
import { getUser, loadUser } from '../middleware/load-user.ts';
import { noStore } from '../middleware/no-store.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import { createInvite, listInvites, revokeInvite } from '../services/invites.service.ts';
import { changeMemberRole, removeMember } from '../services/members.service.ts';
import { listTripStops } from '../services/stops.service.ts';
import {
  createTrip,
  deleteTrip,
  listMyTrips,
  toTrip,
  updateTrip,
} from '../services/trips.service.ts';
import { param } from '../utils/param.ts';
import { createInviteSchema, updateMemberSchema } from '../validation/members.schema.ts';
import { parseBody } from '../validation/parse.ts';
import { createTripSchema, updateTripSchema } from '../validation/trips.schema.ts';
import { registerStopRoutes } from './stops.routes.ts';
import { registerPinRoutes } from './pins.routes.ts';
import { registerNoteRoutes } from './notes.routes.ts';

export function tripsRouter(verifyToken: TokenVerifier): Router {
  const router = express.Router();

  router.use(requireAuth(verifyToken), loadUser, noStore);

  /* ---------- Trips ---------- */

  router.get('/', async (req, res) => {
    res.json(await listMyTrips(getUser(req)));
  });

  router.post('/', async (req, res) => {
    const body = parseBody(createTripSchema, req.body) as CreateTripRequest;
    res.status(201).json(await createTrip(getUser(req), body));
  });

  router.get('/:tripId', loadTrip, requireTripPermission('trip:view'), async (req, res) => {
    res.json(await toTrip(getTrip(req), getTripRole(req)));
  });

  router.patch('/:tripId', loadTrip, requireTripPermission('trip:edit'), async (req, res) => {
    const changes = parseBody(updateTripSchema, req.body) as UpdateTripRequest;
    const trip = getTrip(req);
    const updated = await updateTrip(trip, getTripRole(req), changes);

    // Everyone gets the trip WITHOUT a role: roles differ per person
    const { myRole: _myRole, ...details } = updated;
    tripEvents.publish(updated.id, getUser(req), { type: 'trip.updated', trip: details });
    if (changes.startDate !== undefined || changes.endDate !== undefined) {
      // New dates may have moved the itinerary along with them
      tripEvents.publish(updated.id, getUser(req), {
        type: 'stops.replaced',
        stops: await listTripStops(trip),
      });
    }
    res.json(updated);
  });

  router.delete('/:tripId', loadTrip, requireTripPermission('trip:delete'), async (req, res) => {
    const trip = getTrip(req);
    await deleteTrip(trip);
    tripEvents.publish(trip._id.toString(), getUser(req), { type: 'trip.deleted' });
    res.status(204).end();
  });

  /* ---------- Members ---------- */

  router.patch(
    '/:tripId/members/:userId',
    loadTrip,
    requireTripPermission('members:manage'),
    async (req, res) => {
      const { role } = parseBody(updateMemberSchema, req.body);
      const trip = await changeMemberRole(
        getTrip(req),
        getTripRole(req),
        param(req.params.userId),
        role,
      );
      tripEvents.publish(trip.id, getUser(req), { type: 'members.changed' });
      res.json(trip);
    },
  );

  // Owner removing someone, or a member leaving (the service decides which)
  router.delete('/:tripId/members/:userId', loadTrip, async (req, res) => {
    const userId = param(req.params.userId);
    const trip = getTrip(req);
    await removeMember(trip, getTripRole(req), getUser(req), userId);

    const tripId = trip._id.toString();
    tripEvents.publish(tripId, getUser(req), { type: 'member.removed', userId });
    tripEvents.publish(tripId, getUser(req), { type: 'members.changed' });
    res.status(204).end();
  });

  /* ---------- Invite links ---------- */

  router.post(
    '/:tripId/invites',
    loadTrip,
    requireTripPermission('invites:manage'),
    async (req, res) => {
      const { role } = parseBody(createInviteSchema, req.body);
      res.status(201).json(await createInvite(getTrip(req), getUser(req), role));
    },
  );

  router.get(
    '/:tripId/invites',
    loadTrip,
    requireTripPermission('invites:manage'),
    async (req, res) => {
      res.json(await listInvites(getTrip(req)));
    },
  );

  router.delete(
    '/:tripId/invites/:inviteId',
    loadTrip,
    requireTripPermission('invites:manage'),
    async (req, res) => {
      await revokeInvite(getTrip(req), param(req.params.inviteId));
      res.status(204).end();
    },
  );

  /* ---------- Itinerary ---------- */

  registerStopRoutes(router);
  registerPinRoutes(router);
  registerNoteRoutes(router);

  return router;
}
