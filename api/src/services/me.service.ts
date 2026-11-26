import type { CountryCode, Me, UpdateMeRequest } from '@travlog/shared';
import type { VerifiedIdentity } from '../auth/identity.ts';
import type { UserRecord } from '../models/user.model.ts';
import { findOrCreateByIdentity, updateByUid } from '../repositories/user.repository.ts';

function toMe(user: UserRecord): Me {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    photoUrl: user.photoUrl,
    homeCountry: user.homeCountry as CountryCode | null,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function getMe(identity: VerifiedIdentity): Promise<Me> {
  return toMe(await findOrCreateByIdentity(identity));
}

export async function updateMe(identity: VerifiedIdentity, patch: UpdateMeRequest): Promise<Me> {
  await findOrCreateByIdentity(identity);
  const user = await updateByUid(identity.uid, patch);
  if (!user) throw new Error('user disappeared during update');
  return toMe(user);
}
