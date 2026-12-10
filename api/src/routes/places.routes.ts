import express, { type Router } from 'express';
import { countryName, type CountryCode, type PhotoUrlResponse } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { HttpError } from '../errors.ts';
import type { GoogleApi } from '../google/google-api.ts';
import { requireGoogle } from '../google/require-google.ts';
import { viaGoogle } from '../google/via-google.ts';
import { getUser, loadUser } from '../middleware/load-user.ts';
import { noStore } from '../middleware/no-store.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import { consume } from '../services/usage.service.ts';
import { parseBody } from '../validation/parse.ts';
import {
  PHOTO_NAME,
  PLACE_ID,
  SESSION_TOKEN,
  autocompleteSchema,
  textSearchSchema,
} from '../validation/places.schema.ts';

export function placesRouter(verifyToken: TokenVerifier, google: GoogleApi | undefined): Router {
  const router = express.Router();
  const userId = (req: express.Request) => getUser(req)._id.toString();

  router.use(requireAuth(verifyToken), loadUser, noStore, requireGoogle(google));

  router.post('/autocomplete', async (req, res) => {
    // Validate first: bad input never costs anyone their allowance
    const body = parseBody(autocompleteSchema, req.body);
    await consume(userId(req), 'autocomplete');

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

  // Google's full search (up to 20). Tapped by the user, never automatic: it's a pricier call.
  router.post('/search', async (req, res) => {
    const body = parseBody(textSearchSchema, req.body);
    await consume(userId(req), 'textSearch');

    // Full search has no strict country filter, so name the country in the search itself
    const country = body.country as CountryCode | undefined;
    const hits = await viaGoogle(req, () =>
      google!.textSearch({
        query: country ? `${body.query}, ${countryName(country)}` : body.query,
        regionCode: country,
        near: body.near,
      }),
    );
    res.json(hits);
  });

  // Must come BEFORE '/:placeId', or Express would read "photo" as a place id
  router.get('/photo', async (req, res) => {
    const name = req.query['name'];
    if (typeof name !== 'string' || !PHOTO_NAME.test(name)) {
      throw new HttpError(400, 'invalid_photo');
    }
    const requested = Number(req.query['w'] ?? 800);
    const width = Number.isFinite(requested)
      ? Math.min(1600, Math.max(100, Math.round(requested)))
      : 800;
    await consume(userId(req), 'photo');

    const body: PhotoUrlResponse = {
      url: await viaGoogle(req, () => google!.photoUrl(name, width)),
    };
    res.json(body);
  });

  router.get('/:placeId/info', async (req, res) => {
    const { placeId } = req.params;
    if (!PLACE_ID.test(placeId)) throw new HttpError(400, 'invalid_place_id');
    await consume(userId(req), 'placeInfo');

    res.json(await viaGoogle(req, () => google!.placeInfo(placeId)));
  });

  router.get('/:placeId', async (req, res) => {
    const { placeId } = req.params;
    const session = req.query['session'];
    if (!PLACE_ID.test(placeId)) throw new HttpError(400, 'invalid_place_id');
    if (session !== undefined && (typeof session !== 'string' || !SESSION_TOKEN.test(session))) {
      throw new HttpError(400, 'invalid_session_token');
    }
    await consume(userId(req), 'details');

    const place = await viaGoogle(req, () =>
      google!.placeDetails(placeId, typeof session === 'string' ? session : undefined),
    );
    res.json(place);
  });

  return router;
}
