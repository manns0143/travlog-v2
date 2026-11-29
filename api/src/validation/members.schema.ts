import { z } from 'zod';

const inviteRole = z.enum(['editor', 'viewer']);

export const createInviteSchema = z.strictObject({ role: inviteRole });

export const updateMemberSchema = z.strictObject({ role: inviteRole });

export const inviteTokenSchema = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid invite link'),
});
