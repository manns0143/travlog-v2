import express, { type Router } from 'express';
import { isIsoDate } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { HttpError } from '../errors.ts';
import type { GoogleApi } from '../google/google-api.ts';
import { getTrip, loadTrip, requireTripPermission } from '../middleware/load-trip.ts';
import { getUser, loadUser } from '../middleware/load-user.ts';
import { noStore } from '../middleware/no-store.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import { dayLines } from '../services/lines.service.ts';

/** GET /lines/:tripId?date=YYYY-MM-DD: the lines to draw for one day. */
export function linesRouter(verifyToken: TokenVerifier, google: GoogleApi | undefined): Router {
  const router = express.Router();

  router.use(requireAuth(verifyToken), loadUser, noStore);

  router.get('/:tripId', loadTrip, requireTripPermission('trip:view'), async (req, res) => {
    const date = req.query['date'];
    if (typeof date !== 'string' || !isIsoDate(date)) {
      throw new HttpError(400, 'invalid_date', 'Use ?date=YYYY-MM-DD');
    }
    res.json(await dayLines(getTrip(req), date, getUser(req), google));
  });

  return router;
}
