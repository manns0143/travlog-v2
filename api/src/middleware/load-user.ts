import type { Request, RequestHandler } from 'express';
import type { UserRecord } from '../models/user.model.ts';
import { getUserForIdentity } from '../repositories/user.repository.ts';
import { getIdentity } from './require-auth.ts';

/** After requireAuth: loads the caller's user record into req.user. */
export const loadUser: RequestHandler = async (req, _res, next) => {
  req.user = await getUserForIdentity(getIdentity(req));
  next();
};

export function getUser(req: Request): UserRecord {
  if (!req.user) throw new Error('loadUser must run before this handler');
  return req.user;
}
