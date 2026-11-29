import type { TripRole } from '@travlog/shared';
import type { TripRecord } from '../models/trip.model.ts';
import type { UserRecord } from '../models/user.model.ts';

declare global {
  namespace Express {
    interface Request {
      /** Set by loadUser: the signed-in user's database record. */
      user?: UserRecord;
      /** Set by loadTrip: the trip in the URL, and the caller's role in it. */
      trip?: TripRecord;
      tripRole?: TripRole;
    }
  }
}

export {};
