import { param } from '../utils/param.ts';
import express, { type Router } from 'express';
import type { CreateTripRequest, UpdateTripRequest } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { getTrip, getTripRole, loadTrip, requireTripPermission } from '../middleware/load-trip.ts';
import { getUser, loadUser } from '../middleware/load-user.ts';
import { noStore } from '../middleware/no-store.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import { createInvite, listInvites, revokeInvite } from '../services/invites.service.ts';
import { changeMemberRole, removeMember } from '../services/members.service.ts';
import {
  createTrip,
  deleteTrip,
  listMyTrips,
  toTrip,
  updateTrip,
} from '../services/trips.service.ts';
import { createInviteSchema, updateMemberSchema } from '../validation/members.schema.ts';
import { parseBody } from '../validation/parse.ts';
import { createTripSchema, updateTripSchema } from '../validation/trips.schema.ts';
import { registerStopRoutes } from './stops.routes.ts';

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
    res.json(await updateTrip(getTrip(req), getTripRole(req), changes));
  });

  router.delete('/:tripId', loadTrip, requireTripPermission('trip:delete'), async (req, res) => {
    await deleteTrip(getTrip(req));
    res.status(204).end();
  });

  /* ---------- Members ---------- */

  router.patch(
    '/:tripId/members/:userId',
    loadTrip,
    requireTripPermission('members:manage'),
    async (req, res) => {
      const { role } = parseBody(updateMemberSchema, req.body);
      res.json(
        await changeMemberRole(getTrip(req), getTripRole(req), param(req.params.userId), role),
      );
    },
  );

  // Owner removing someone, or a member leaving (the service decides which)
  router.delete('/:tripId/members/:userId', loadTrip, async (req, res) => {
    await removeMember(getTrip(req), getTripRole(req), getUser(req), param(req.params.userId));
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

  return router;
}
