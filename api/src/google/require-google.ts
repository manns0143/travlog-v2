import type { RequestHandler } from 'express';
import { HttpError } from '../errors.ts';
import type { GoogleApi } from './google-api.ts';

/** 503 instead of a crash when the API runs without Google keys. */
export function requireGoogle(google: GoogleApi | undefined): RequestHandler {
  return (_req, _res, next) => {
    if (!google) throw new HttpError(503, 'google_not_configured', 'Maps aren’t set up yet');
    next();
  };
}
