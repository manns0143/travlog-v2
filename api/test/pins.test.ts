import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { CreatedInvite, Pin, Trip, TripLiveMessage } from '@travlog/shared';
import { tripEvents } from '../src/events/trip-events.ts';
import { PinModel } from '../src/models/pin.model.ts';
import { app, as, createTrip, resetDb, signUp, startDb, type Person } from './support/setup.ts';

const PHO = { lat: 21.0331, lng: 105.8456 };

let trip: Trip;
const ids = {} as Record<Person, string>;
let events: TripLiveMessage[] = [];
let unsubscribe: () => void = () => {};
let stopDb: () => Promise<void>;

beforeAll(async () => {
  stopDb = await startDb();
  await PinModel.init();
});

afterAll(async () => {
  await stopDb();
});

beforeEach(async () => {
  await Promise.all([resetDb(), PinModel.deleteMany({})]);
  for (const who of ['alice', 'bob', 'carol', 'dave'] as Person[])
    ids[who] = await signUp(who, 'IN');
  trip = await createTrip('alice', { name: 'Vietnam 2026', destination: 'VN' });
  await join('bob', 'editor');
  await join('carol', 'viewer');
  events = [];
  unsubscribe = tripEvents.subscribe((m) => events.push(m));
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

const pinsUrl = () => `/trips/${trip.id}/pins`;

async function addPin(
  who: Person,
  body: object = { name: 'Pho Gia Truyen', location: PHO },
): Promise<Pin> {
  const res = await request(app).post(pinsUrl()).set(as(who)).send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as Pin;
}

const list = async (who: Person = 'alice') =>
  (await request(app).get(pinsUrl()).set(as(who))).body as Pin[];

describe('pins', () => {
  it('editors add pins everyone can see; viewers can’t add; outsiders get 404', async () => {
    const pin = await addPin('bob');
    expect(pin).toMatchObject({
      name: 'Pho Gia Truyen',
      category: 'sight',
      createdBy: ids.bob,
      location: PHO,
    });
    expect(await list('carol')).toHaveLength(1);

    expect(
      (await request(app).post(pinsUrl()).set(as('carol')).send({ name: 'x', location: PHO }))
        .status,
    ).toBe(403);
    expect((await request(app).get(pinsUrl()).set(as('dave'))).status).toBe(404);
  });

  it('only the person who added a pin can edit it', async () => {
    const pin = await addPin('bob');

    const byOwner = await request(app)
      .patch(`${pinsUrl()}/${pin.id}`)
      .set(as('alice'))
      .send({ name: 'x' });
    expect(byOwner.status).toBe(403);
    expect(byOwner.body.error).toBe('not_your_pin');

    const byCreator = await request(app)
      .patch(`${pinsUrl()}/${pin.id}`)
      .set(as('bob'))
      .send({ category: 'food', note: 'Get there by 7' });
    expect(byCreator.body).toMatchObject({ category: 'food', note: 'Get there by 7' });
  });

  it('delete hides a pin for everyone, and Undo brings back the same pin', async () => {
    const pin = await addPin('bob');
    expect((await request(app).delete(`${pinsUrl()}/${pin.id}`).set(as('bob'))).status).toBe(204);
    expect(await list()).toEqual([]);

    const restored = await request(app).post(`${pinsUrl()}/${pin.id}/restore`).set(as('bob'));
    expect(restored.status).toBe(200);
    expect(restored.body).toMatchObject({ id: pin.id, createdBy: ids.bob });
    expect(await list()).toHaveLength(1);
  });

  it('the owner may delete anyone’s pin; others may not', async () => {
    const pin = await addPin('bob');
    expect((await request(app).delete(`${pinsUrl()}/${pin.id}`).set(as('carol'))).status).toBe(403);
    expect((await request(app).delete(`${pinsUrl()}/${pin.id}`).set(as('alice'))).status).toBe(204);
  });

  it('Undo stops working an hour after deleting', async () => {
    const pin = await addPin('bob');
    await request(app).delete(`${pinsUrl()}/${pin.id}`).set(as('bob'));
    await PinModel.updateOne(
      { _id: pin.id },
      { $set: { deletedAt: new Date(Date.now() - 2 * 3600_000) } },
    );

    const late = await request(app).post(`${pinsUrl()}/${pin.id}/restore`).set(as('bob'));
    expect(late.status).toBe(410);
    expect(late.body.error).toBe('restore_expired');
  });

  it('rejects invalid pins', async () => {
    const bad = [
      { name: 'x'.repeat(81), location: PHO },
      { name: 'x', location: PHO, category: 'museum' },
      { name: 'x', location: PHO, colour: 'red' },
      { name: 'x' },
    ];
    for (const body of bad) {
      expect((await request(app).post(pinsUrl()).set(as('alice')).send(body)).status).toBe(400);
    }
  });

  it('announces adds, edits, deletes and undos live', async () => {
    const pin = await addPin('bob');
    await request(app).patch(`${pinsUrl()}/${pin.id}`).set(as('bob')).send({ name: 'Pho!' });
    await request(app).delete(`${pinsUrl()}/${pin.id}`).set(as('bob'));
    await request(app).post(`${pinsUrl()}/${pin.id}/restore`).set(as('bob'));

    expect(events.map((e) => e.type)).toEqual([
      'pin.upserted',
      'pin.upserted',
      'pin.deleted',
      'pin.upserted',
    ]);
    expect(events[2]).toMatchObject({ pinId: pin.id, by: { name: 'Bob' } });
  });

  it('cleans up: deleted pins expire after a day, and deleting the trip removes its pins', async () => {
    const indexes = await PinModel.collection.indexes();
    expect(indexes.some((i) => i.key['deletedAt'] === 1 && i.expireAfterSeconds === 86_400)).toBe(
      true,
    );

    await addPin('bob');
    await request(app).delete(`/trips/${trip.id}`).set(as('alice'));
    expect(await PinModel.countDocuments({})).toBe(0);
  });
});
