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

import type { Trip } from '@travlog/shared';

/** A dated trip owned by the test user. */
export const baseTrip: Trip = {
  id: 'trip-1',
  name: 'Vietnam 2026',
  origin: 'IN',
  destination: 'VN',
  startDate: '2026-11-07',
  endDate: '2026-11-13',
  myRole: 'owner',
  members: [],
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};
