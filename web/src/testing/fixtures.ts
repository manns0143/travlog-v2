import type { Me } from '@travlog/shared';

/** A complete, signed-in profile for tests. Spread and override what a test needs. */
export const baseMe: Me = {
  id: 'user-1',
  email: 'mann@example.com',
  name: 'Mann',
  photoUrl: null,
  homeCountry: 'IN',
  createdAt: '2026-11-01T00:00:00.000Z',
};
