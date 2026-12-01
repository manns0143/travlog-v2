import express, { type Router } from 'express';
import type { TokenVerifier } from '../auth/identity.ts';
import { tripEvents } from '../events/trip-events.ts';
import { getUser, loadUser } from '../middleware/load-user.ts';
import { noStore } from '../middleware/no-store.ts';
import { requireAuth } from '../middleware/require-auth.ts';
import { acceptInvite, previewInvite } from '../services/invites.service.ts';
import { inviteTokenSchema } from '../validation/members.schema.ts';
import { parseBody } from '../validation/parse.ts';

/** The token travels in the request BODY, never the URL, so it can't end up in request logs. */
export function invitesRouter(verifyToken: TokenVerifier): Router {
  const router = express.Router();

  router.use(requireAuth(verifyToken), loadUser, noStore);

  router.post('/lookup', async (req, res) => {
    const { token } = parseBody(inviteTokenSchema, req.body);
    res.json(await previewInvite(token, getUser(req)));
  });

  router.post('/accept', async (req, res) => {
    const { token } = parseBody(inviteTokenSchema, req.body);
    const result = await acceptInvite(token, getUser(req));
    tripEvents.publish(result.tripId, getUser(req), { type: 'members.changed' });
    res.json(result);
  });

  return router;
}
