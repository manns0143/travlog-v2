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

import type { Stop } from '@travlog/shared';

/** A stop on the test trip. Override what a test needs. */
export function makeStop(overrides: Partial<Stop> & { id: string }): Stop {
  return {
    tripId: 'trip-1',
    date: '2026-11-07',
    order: 0,
    name: overrides.id,
    placeId: null,
    address: null,
    location: { lat: 21.03, lng: 105.85 },
    kind: 'destination',
    arriveBy: null,
    time: null,
    flight: null,
    note: null,
    createdBy: 'user-1',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    ...overrides,
  };
}
