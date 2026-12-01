import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { io as connect, type Socket } from 'socket.io-client';
import type { CreatedInvite, Trip, TripLiveMessage } from '@travlog/shared';
import { attachLiveSync, type LiveSync } from '../src/live/live-sync.ts';
import { StopModel } from '../src/models/stop.model.ts';
import {
  app,
  as,
  createTrip,
  fakeVerify,
  resetDb,
  signUp,
  startDb,
  type Person,
} from './support/setup.ts';

const HANOI = { lat: 21.0287, lng: 105.8524 };

let httpServer: HttpServer;
let live: LiveSync;
let url: string;
let stopDb: () => Promise<void>;
let trip: Trip;
const ids = {} as Record<Person, string>;
let clients: Socket[] = [];

beforeAll(async () => {
  stopDb = await startDb();
  await StopModel.init();
  httpServer = createServer(app);
  live = attachLiveSync(httpServer, {
    verifyToken: fakeVerify,
    allowedOrigins: ['http://localhost:4200'],
  });
  await new Promise<void>((resolve) => httpServer.listen(0, resolve)); // any free port
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await live.close();
  await stopDb();
});

beforeEach(async () => {
  await Promise.all([resetDb(), StopModel.deleteMany({})]);
  for (const who of ['alice', 'bob', 'carol'] as Person[]) ids[who] = await signUp(who, 'IN');
  trip = await createTrip('alice', { name: 'Vietnam 2026', destination: 'VN' });
  const invite = await request(app)
    .post(`/trips/${trip.id}/invites`)
    .set(as('alice'))
    .send({ role: 'viewer' });
  await request(app)
    .post('/invites/accept')
    .set(as('bob'))
    .send({ token: (invite.body as CreatedInvite).token });
});

afterEach(() => {
  for (const socket of clients) socket.disconnect();
  clients = [];
});

/** A phone's live connection. */
function phone(token: string | undefined): Socket {
  const socket = connect(url, {
    auth: token === undefined ? {} : { token },
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  clients.push(socket);
  return socket;
}

const tokenOf = (who: Person) => `${who}.token.sig`;

function connected(socket: Socket): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
}

async function signedInPhone(who: Person): Promise<Socket> {
  const socket = phone(tokenOf(who));
  await connected(socket);
  return socket;
}

function next<T>(socket: Socket, event: string, ms = 2000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event} within ${ms} ms`)), ms);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function nothing(socket: Socket, event: string, ms = 300): Promise<void> {
  return new Promise((resolve, reject) => {
    const handler = () => reject(new Error(`unexpected ${event}`));
    socket.once(event, handler);
    setTimeout(() => {
      socket.off(event, handler);
      resolve();
    }, ms);
  });
}

const join = (socket: Socket, tripId: string) => socket.emitWithAck('trip:join', tripId);

const addStop = (name: string) =>
  request(app).post(`/trips/${trip.id}/stops`).set(as('alice')).send({ name, location: HANOI });

describe('live sync', () => {
  it('refuses connections without a valid sign-in', async () => {
    await expect(connected(phone(undefined))).rejects.toMatchObject({ message: 'unauthenticated' });
    await expect(connected(phone('fake.token.here'))).rejects.toMatchObject({
      message: 'invalid_token',
    });
  });

  it('lets members join a trip, but not outsiders', async () => {
    expect(await join(await signedInPhone('alice'), trip.id)).toEqual({ ok: true });
    expect(await join(await signedInPhone('carol'), trip.id)).toEqual({
      ok: false,
      error: 'trip_not_found',
    });
    expect(await join(await signedInPhone('alice'), 'garbage')).toEqual({
      ok: false,
      error: 'invalid_trip',
    });
  });

  it('delivers changes to everyone in the trip, and only them', async () => {
    const alice = await signedInPhone('alice');
    const bob = await signedInPhone('bob');
    const carol = await signedInPhone('carol'); // connected, but not in this trip
    await join(alice, trip.id);
    await join(bob, trip.id);

    const bobGets = next<TripLiveMessage>(bob, 'trip:event');
    const aliceGets = next<TripLiveMessage>(alice, 'trip:event');
    const carolGetsNothing = nothing(carol, 'trip:event');
    await addStop('Hoan Kiem Lake');

    expect(await bobGets).toMatchObject({
      type: 'stop.upserted',
      tripId: trip.id,
      by: { name: 'Alice' },
      stop: { name: 'Hoan Kiem Lake' },
    });
    expect((await aliceGets).type).toBe('stop.upserted');
    await carolGetsNothing;
  });

  it('cuts off a removed member immediately', async () => {
    const bob = await signedInPhone('bob');
    await join(bob, trip.id);

    const lost = next<{ tripId: string }>(bob, 'trip:access-lost');
    await request(app).delete(`/trips/${trip.id}/members/${ids.bob}`).set(as('alice'));
    expect(await lost).toEqual({ tripId: trip.id });

    const silence = nothing(bob, 'trip:event');
    await addStop('After Bob left');
    await silence;
  });

  it('tells everyone when the trip is deleted', async () => {
    const bob = await signedInPhone('bob');
    await join(bob, trip.id);

    const event = next<TripLiveMessage>(bob, 'trip:event');
    const lost = next<{ tripId: string }>(bob, 'trip:access-lost');
    await request(app).delete(`/trips/${trip.id}`).set(as('alice'));

    expect((await event).type).toBe('trip.deleted');
    expect(await lost).toEqual({ tripId: trip.id });
  });

  it('stops sending updates after leaving the trip', async () => {
    const bob = await signedInPhone('bob');
    await join(bob, trip.id);
    bob.emit('trip:leave', trip.id);
    await new Promise((resolve) => setTimeout(resolve, 50)); // let the server process it

    const silence = nothing(bob, 'trip:event');
    await addStop('Nobody listening');
    await silence;
  });
});
