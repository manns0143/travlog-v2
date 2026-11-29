import express, { type Router } from 'express';
import type { MapKeyResponse } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { HttpError } from '../errors.ts';
import { loadUser } from '../middleware/load-user.ts';
import { noStore } from '../middleware/no-store.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import { requireUsage } from '../middleware/require-usage.ts';

/**
 * The browser key is locked to our website and to the Maps JavaScript API only.
 * Handing it out through the API lets us count map loads, like v1's Worker did.
 */
export function mapsRouter(verifyToken: TokenVerifier, browserKey: string | undefined): Router {
  const router = express.Router();

  router.use(requireAuth(verifyToken), loadUser, noStore);

  router.get(
    '/key',
    (_req, _res, next) => {
      if (!browserKey) throw new HttpError(503, 'google_not_configured', 'Maps aren’t set up yet');
      next();
    },
    requireUsage('map'),
    (_req, res) => {
      const body: MapKeyResponse = { key: browserKey! };
      res.json(body);
    },
  );

  return router;
}
