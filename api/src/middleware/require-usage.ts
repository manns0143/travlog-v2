import type { RequestHandler } from 'express';
import { consume } from '../services/usage.service.ts';
import type { UsageKind } from '../usage/limits.ts';
import { getUser } from './load-user.ts';

/** After loadUser: counts one call of this kind, or answers 429 if a limit is reached. */
export function requireUsage(kind: UsageKind): RequestHandler {
  return async (req, _res, next) => {
    await consume(getUser(req)._id.toString(), kind);
    next();
  };
}
