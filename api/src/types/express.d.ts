import type { VerifiedIdentity } from '../auth/identity.ts';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth once the caller's token is verified. */
      identity?: VerifiedIdentity;
    }
  }
}

export {};
