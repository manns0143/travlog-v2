import express, { type Router } from 'express';
import type { CreateTripRequest, UpdateTripRequest } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { getTrip, getTripRole, loadTrip, requireTripPermission } from '../middleware/load-trip.ts';
import { getUser, loadUser } from '../middleware/load-user.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import {
  createTrip,
  deleteTrip,
  listMyTrips,
  toTrip,
  updateTrip,
} from '../services/trips.service.ts';
import { parseBody } from '../validation/parse.ts';
import { createTripSchema, updateTripSchema } from '../validation/trips.schema.ts';

export function tripsRouter(verifyToken: TokenVerifier): Router {
  const router = express.Router();

  router.use(requireAuth(verifyToken), loadUser);
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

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

  return router;
}
