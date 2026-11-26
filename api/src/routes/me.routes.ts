import express, { type Router } from 'express';
import type { UpdateMeRequest } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { getIdentity, requireAuth } from '../middleware/require-auth.ts';
import { getMe, updateMe } from '../services/me.service.ts';
import { updateMeSchema } from '../validation/me.schema.ts';

export function meRouter(verifyToken: TokenVerifier): Router {
  const router = express.Router();

  router.use(requireAuth(verifyToken));
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store'); // never cache someone's profile
    next();
  });

  router.get('/', async (req, res) => {
    res.json(await getMe(getIdentity(req)));
  });

  router.patch('/', async (req, res) => {
    const parsed = updateMeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'invalid_body',
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      });
      return;
    }
    res.json(await updateMe(getIdentity(req), parsed.data as UpdateMeRequest));
  });

  return router;
}
