import type { TripRole } from '@travlog/shared';

export type TripAction =
  | 'trip:view'
  | 'trip:edit'
  | 'content:edit' // pins, notes, itinerary (Phase 2)
  | 'trip:delete'
  | 'members:manage'
  | 'invites:manage'
  | 'trip:leave';

/** The single source of truth for who can do what inside a trip. */
const ALLOWED: Record<TripAction, readonly TripRole[]> = {
  'trip:view': ['owner', 'editor', 'viewer'],
  'trip:edit': ['owner', 'editor'],
  'content:edit': ['owner', 'editor'],
  'trip:delete': ['owner'],
  'members:manage': ['owner'],
  'invites:manage': ['owner'],
  'trip:leave': ['editor', 'viewer'], // the owner can't leave their own trip
};

/** Can someone with this role (or no role at all) do this? */
export function can(role: TripRole | null | undefined, action: TripAction): boolean {
  return role != null && ALLOWED[action].includes(role);
}
