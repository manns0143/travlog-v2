import type { Request } from 'express';
import { HttpError } from '../errors.ts';
import { GoogleError } from './google-http.ts';

/** Runs a Google call; turns Google failures into a friendly 502 and logs the real reason. */
export async function viaGoogle<T>(req: Request, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (err) {
    if (err instanceof GoogleError) {
      req.log.warn({ err }, 'google call failed');
      throw new HttpError(
        502,
        'google_unavailable',
        'Google Maps isn’t responding. Please try again in a moment.',
      );
    }
    throw err;
  }
}
