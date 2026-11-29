import type { VerifiedIdentity } from '../auth/identity.ts';
import { UserModel, type UserRecord } from '../models/user.model.ts';

const MAX_NAME = 60;

function defaultName(identity: VerifiedIdentity): string {
  const fromGoogle = identity.name?.trim();
  const fromEmail = identity.email?.split('@')[0];
  return (fromGoogle || fromEmail || 'Traveller').slice(0, MAX_NAME);
}

async function upsertOnce(identity: VerifiedIdentity): Promise<UserRecord> {
  const user = await UserModel.findOneAndUpdate(
    { firebaseUid: identity.uid },
    {
      // Refresh these from Google on every visit
      $set: { email: identity.email, photoUrl: identity.picture },
      // Only on first visit: the user can rename themselves later
      $setOnInsert: { name: defaultName(identity) },
    },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
  ).lean<UserRecord>();

  if (!user) throw new Error('upsert returned no document');
  return user;
}

/** The user for this sign-in, created on first visit. Safe when two first requests race. */
export async function findOrCreateByIdentity(identity: VerifiedIdentity): Promise<UserRecord> {
  try {
    return await upsertOnce(identity);
  } catch (err) {
    // Two simultaneous first visits: one insert wins, the other hits the unique index.
    // Retrying finds the winner's document.
    if ((err as { code?: unknown }).code === 11000) return upsertOnce(identity);
    throw err;
  }
}

export async function updateByUid(
  uid: string,
  patch: { name?: string; homeCountry?: string },
): Promise<UserRecord | null> {
  return UserModel.findOneAndUpdate(
    { firebaseUid: uid },
    { $set: patch },
    { returnDocument: 'after', runValidators: true },
  ).lean<UserRecord>();
}

/** Read-only lookup for normal requests; creates the user only on their very first request. */
export async function getUserForIdentity(identity: VerifiedIdentity): Promise<UserRecord> {
  const existing = await UserModel.findOne({ firebaseUid: identity.uid }).lean<UserRecord>();
  return existing ?? findOrCreateByIdentity(identity);
}

/** Names and photos for a list of users (e.g. a trip's members). */
export function findUsersByIds(ids: UserRecord['_id'][]) {
  return UserModel.find({ _id: { $in: ids } }, { name: 1, photoUrl: 1 }).lean<
    Pick<UserRecord, '_id' | 'name' | 'photoUrl'>[]
  >();
}
