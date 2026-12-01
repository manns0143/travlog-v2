import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { CreatedInvite, Stop, Trip, TripLiveMessage } from '@travlog/shared';
import { tripEvents } from '../src/events/trip-events.ts';
import { StopModel } from '../src/models/stop.model.ts';
import { app, as, createTrip, resetDb, signUp, startDb, type Person } from './support/setup.ts';

const HANOI = { lat: 21.0287, lng: 105.8524 };

let trip: Trip;
const ids = {} as Record<Person, string>;
let received: TripLiveMessage[] = [];
let unsubscribe: () => void = () => {};
let stopDb: () => Promise<void>;

beforeAll(async () => {
  stopDb = await startDb();
  await StopModel.init();
});

afterAll(async () => {
  await stopDb();
});

beforeEach(async () => {
  await Promise.all([resetDb(), StopModel.deleteMany({})]);
  for (const who of ['alice', 'bob', 'carol'] as Person[]) ids[who] = await signUp(who, 'IN');
  trip = await createTrip('alice', {
    name: 'Vietnam 2026',
    destination: 'VN',
    startDate: '2026-11-07',
    endDate: '2026-11-13',
  });
  received = [];
  unsubscribe = tripEvents.subscribe((message) => received.push(message));
});

afterEach(() => unsubscribe());

async function join(who: Person, role: 'editor' | 'viewer') {
  const invite = await request(app)
    .post(`/trips/${trip.id}/invites`)
    .set(as('alice'))
    .send({ role });
  await request(app)
    .post('/invites/accept')
    .set(as(who))
    .send({ token: (invite.body as CreatedInvite).token });
}

const stopsUrl = () => `/trips/${trip.id}/stops`;
const types = () => received.map((m) => m.type);

describe('live events', () => {
  it('announces every stop change, with who did it', async () => {
    const created = await request(app)
      .post(stopsUrl())
      .set(as('alice'))
      .send({ name: 'Hoan Kiem Lake', location: HANOI, date: '2026-11-07' });
    const stop = created.body as Stop;
    const second = await request(app)
      .post(stopsUrl())
      .set(as('alice'))
      .send({ name: 'Temple', location: HANOI, date: '2026-11-07' });

    await request(app).patch(`${stopsUrl()}/${stop.id}`).set(as('alice')).send({ time: '10:00' });
    await request(app)
      .put(`${stopsUrl()}/order`)
      .set(as('alice'))
      .send({ date: '2026-11-07', stopIds: [second.body.id, stop.id] });
    await request(app).delete(`${stopsUrl()}/${stop.id}`).set(as('alice'));

    expect(types()).toEqual([
      'stop.upserted',
      'stop.upserted',
      'stop.upserted',
      'stops.replaced',
      'stop.deleted',
    ]);
    expect(received[0]).toMatchObject({
      tripId: trip.id,
      by: { userId: ids.alice, name: 'Alice' },
      stop: { name: 'Hoan Kiem Lake' },
    });
    expect(received[2]).toMatchObject({ stop: { time: '10:00' } });
    expect(received[4]).toMatchObject({ stopId: stop.id });
  });

  it('never includes anyone’s role in trip updates', async () => {
    await request(app).patch(`/trips/${trip.id}`).set(as('alice')).send({ name: 'Vietnam 🌴' });
    expect(types()).toEqual(['trip.updated']);
    const update = received[0] as Extract<TripLiveMessage, { type: 'trip.updated' }>;
    expect(update.trip.name).toBe('Vietnam 🌴');
    expect(update.trip).not.toHaveProperty('myRole');
  });

  it('announces moved stops when the trip’s dates move', async () => {
    await request(app)
      .post(stopsUrl())
      .set(as('alice'))
      .send({ name: 'Lake', location: HANOI, date: '2026-11-07' });
    received = [];

    await request(app)
      .patch(`/trips/${trip.id}`)
      .set(as('alice'))
      .send({ startDate: '2026-11-14', endDate: '2026-11-20' });

    expect(types()).toEqual(['trip.updated', 'stops.replaced']);
    const replaced = received[1] as Extract<TripLiveMessage, { type: 'stops.replaced' }>;
    expect(replaced.stops[0]?.date).toBe('2026-11-14');
  });

  it('announces people joining, and removals (with who was removed)', async () => {
    await join('bob', 'editor');
    expect(types()).toContain('members.changed');
    received = [];

    await request(app).delete(`/trips/${trip.id}/members/${ids.bob}`).set(as('alice'));
    expect(types()).toEqual(['member.removed', 'members.changed']);
    expect(received[0]).toMatchObject({ userId: ids.bob });
  });

  it('announces nothing for refused or invalid changes', async () => {
    await join('carol', 'viewer');
    received = [];

    await request(app).post(stopsUrl()).set(as('carol')).send({ name: 'x', location: HANOI }); // 403
    await request(app).post(stopsUrl()).set(as('alice')).send({ name: '' }); // 400
    await request(app).patch(`/trips/${trip.id}`).set(as('bob')).send({ name: 'x' }); // 404
    expect(received).toEqual([]);
  });

  it('a crashing listener never breaks the request', async () => {
    const stopCrashing = tripEvents.subscribe(() => {
      throw new Error('listener bug');
    });
    const res = await request(app)
      .post(stopsUrl())
      .set(as('alice'))
      .send({ name: 'Still saved', location: HANOI });
    stopCrashing();

    expect(res.status).toBe(201);
    expect(types()).toEqual(['stop.upserted']); // other listeners still got it
  });
});
