import { describe, expect, it } from 'vitest';
import type { TripRole } from '@travlog/shared';
import { can, type TripAction } from '../src/auth/permissions.ts';

// The permissions table, written out by hand as the spec
const expected: Record<TripAction, Record<TripRole, boolean>> = {
  'trip:view': { owner: true, editor: true, viewer: true },
  'trip:edit': { owner: true, editor: true, viewer: false },
  'content:edit': { owner: true, editor: true, viewer: false },
  'trip:delete': { owner: true, editor: false, viewer: false },
  'members:manage': { owner: true, editor: false, viewer: false },
  'invites:manage': { owner: true, editor: false, viewer: false },
  'trip:leave': { owner: false, editor: true, viewer: true },
};

const cases = Object.entries(expected).flatMap(([action, roles]) =>
  Object.entries(roles).map(([role, allowed]) => ({
    action: action as TripAction,
    role: role as TripRole,
    allowed,
  })),
);

describe('can(role, action)', () => {
  it.each(cases)('$role → $action = $allowed', ({ role, action, allowed }) => {
    expect(can(role, action)).toBe(allowed);
  });

  it('allows nothing for someone who is not a member', () => {
    for (const action of Object.keys(expected) as TripAction[]) {
      expect(can(null, action)).toBe(false);
      expect(can(undefined, action)).toBe(false);
    }
  });
});
