import type { Request, RequestHandler } from 'express';
import type { TokenVerifier, VerifiedIdentity } from '../auth/identity.ts';

// "Bearer <JWT>": a JWT is three base64url parts joined by dots
const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

/** Lets the request through only with a valid sign-in token; otherwise 401. */
export function requireAuth(verify: TokenVerifier): RequestHandler {
  return async (req, res, next) => {
    const token = BEARER.exec(req.headers.authorization ?? '')?.[1];
    if (!token) {
      res.status(401).json({ error: 'unauthenticated' });
      return;
    }

    try {
      req.identity = await verify(token);
    } catch (err) {
      req.log?.info({ err }, 'sign-in token rejected');
      res.status(401).json({ error: 'invalid_token' });
      return;
    }

    next();
  };
}

/** Use inside handlers that sit behind requireAuth. */
export function getIdentity(req: Request): VerifiedIdentity {
  if (!req.identity) throw new Error('requireAuth must run before this handler');
  return req.identity;
}
