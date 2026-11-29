import type { RequestHandler } from 'express';

/** Private, per-user data: never let a browser or proxy cache it. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
};
