import express, { type Router } from 'express';
import type { RouteMode } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { HttpError } from '../errors.ts';
import type { GoogleApi } from '../google/google-api.ts';
import { requireGoogle } from '../google/require-google.ts';
import { viaGoogle } from '../google/via-google.ts';
import { getUser, loadUser } from '../middleware/load-user.ts';
import { noStore } from '../middleware/no-store.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import { consume } from '../services/usage.service.ts';
import type { UsageKind } from '../usage/limits.ts';
import { parseBody } from '../validation/parse.ts';
import { routeSchema } from '../validation/places.schema.ts';

/** Each mode is priced differently by Google, so each counts against its own limit. */
const KIND: Record<RouteMode, UsageKind> = {
  walk: 'route',
  drive: 'route',
  driveTraffic: 'routePro',
  motorbike: 'routeBike',
};

export function directionsRouter(
  verifyToken: TokenVerifier,
  google: GoogleApi | undefined,
): Router {
  const router = express.Router();

  router.use(requireAuth(verifyToken), loadUser, noStore, requireGoogle(google));

  router.post('/', async (req, res) => {
    const body = parseBody(routeSchema, req.body);
    await consume(getUser(req)._id.toString(), KIND[body.mode]);

    const route = await viaGoogle(req, () => google!.computeRoute(body));
    if (!route) throw new HttpError(404, 'no_route', 'No route found for this way of travelling');
    res.json(route);
  });

  return router;
}
