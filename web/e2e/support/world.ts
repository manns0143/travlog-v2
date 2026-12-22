/** Everything the fake API knows. Each test gets a fresh copy. */
export type Role = 'owner' | 'editor' | 'viewer';

const TODAY = new Date().toISOString().slice(0, 10);
const addDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

export function makeWorld(role: Role = 'owner') {
  const me = {
    id: 'u1',
    email: 'owner@example.com',
    name: 'Test Owner',
    photoUrl: null,
    homeCountry: 'IN',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const trip = {
    id: 't1',
    name: 'Vietnam',
    origin: 'IN',
    destination: 'VN',
    // 30 days ahead: no smart-opening redirect, and not "now"
    startDate: addDays(30),
    endDate: addDays(36),
    myRole: role,
    members: [
      {
        userId: 'u1',
        name: 'Test Owner',
        photoUrl: null,
        role,
        joinedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const stop = (id: string, name: string, order: number, lat: number, lng: number) => ({
    id,
    tripId: 't1',
    date: trip.startDate,
    order,
    name,
    placeId: null,
    address: 'Hanoi',
    location: { lat, lng },
    kind: order === 0 ? 'hotel' : 'sight',
    arriveBy: null,
    time: null,
    flight: null,
    note: null,
    createdBy: 'u1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  return {
    today: TODAY,
    /** true = every API call fails like a dropped network */
    down: false,
    me,
    trip,
    stops: [
      stop('s1', 'Old Quarter Hotel', 0, 21.034, 105.85),
      stop('s2', 'Temple of Literature', 1, 21.0293, 105.8355),
    ],
    pins: [
      {
        id: 'p1',
        tripId: 't1',
        name: 'Cong Caphe',
        note: 'Coconut coffee',
        category: 'food',
        placeId: 'ChIJ_cong_caphe_1',
        address: 'Hanoi',
        location: { lat: 21.0331, lng: 105.8456 },
        createdBy: 'u1',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ],
    notes: [
      {
        id: 'n1',
        tripId: 't1',
        title: 'Packing',
        items: [
          {
            id: 'i1',
            text: 'Passport',
            done: false,
            createdBy: 'u1',
            createdAt: '2026-01-03T00:00:00.000Z',
          },
        ],
        createdBy: 'u1',
        createdAt: '2026-01-03T00:00:00.000Z',
        updatedAt: '2026-01-03T00:00:00.000Z',
      },
    ],
    /** "METHOD /path" of every API call, for checks like "Google was never asked" */
    calls: [] as string[],
  };
}

export type World = ReturnType<typeof makeWorld>;
