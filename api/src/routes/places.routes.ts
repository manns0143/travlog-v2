import express, { type RequestHandler, type Router } from 'express';
import type { TokenVerifier } from '../auth/identity.ts';
import { HttpError } from '../errors.ts';
import type { GoogleApi } from '../google/google-api.ts';
import { viaGoogle } from '../google/via-google.ts';
import { getUser, loadUser } from '../middleware/load-user.ts';
import { noStore } from '../middleware/no-store.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import { consume } from '../services/usage.service.ts';
import { parseBody } from '../validation/parse.ts';
import { PLACE_ID, SESSION_TOKEN, autocompleteSchema } from '../validation/places.schema.ts';

export function placesRouter(verifyToken: TokenVerifier, google: GoogleApi | undefined): Router {
  const router = express.Router();

  const requireGoogle: RequestHandler = (_req, _res, next) => {
    if (!google) throw new HttpError(503, 'google_not_configured', 'Maps aren’t set up yet');
    next();
  };

  router.use(requireAuth(verifyToken), loadUser, noStore, requireGoogle);

  router.post('/autocomplete', async (req, res) => {
    // Validate first: bad input never costs anyone their allowance
    const body = parseBody(autocompleteSchema, req.body);
    await consume(getUser(req)._id.toString(), 'autocomplete');

    const suggestions = await viaGoogle(req, () =>
      google!.autocomplete({
        input: body.input,
        sessionToken: body.sessionToken,
        regionCode: body.country,
        near: body.near,
      }),
    );
    res.json(suggestions);
  });

  router.get('/:placeId', async (req, res) => {
    const { placeId } = req.params;
    const session = req.query['session'];
    if (!PLACE_ID.test(placeId)) throw new HttpError(400, 'invalid_place_id');
    if (session !== undefined && (typeof session !== 'string' || !SESSION_TOKEN.test(session))) {
      throw new HttpError(400, 'invalid_session_token');
    }
    await consume(getUser(req)._id.toString(), 'details');

    const place = await viaGoogle(req, () =>
      google!.placeDetails(placeId, typeof session === 'string' ? session : undefined),
    );
    res.json(place);
  });

  return router;
}
