import request from 'supertest';
import { expect } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Trip } from '@travlog/shared';
import type { TokenVerifier, VerifiedIdentity } from '../../src/auth/identity.ts';
import { createApp } from '../../src/app.ts';
import { connectDb, disconnectDb } from '../../src/db.ts';
import { InviteModel } from '../../src/models/invite.model.ts';
import { TripModel } from '../../src/models/trip.model.ts';
import { UserModel } from '../../src/models/user.model.ts';

export type Person = 'alice' | 'bob' | 'carol' | 'dave';

const identities: Record<string, VerifiedIdentity> = Object.fromEntries(
  (['alice', 'bob', 'carol', 'dave'] as const).map((who) => [
    `${who}.token.sig`,
    {
      uid: `${who}-uid`,
      email: `${who}@example.com`,
      name: who.charAt(0).toUpperCase() + who.slice(1),
      picture: null,
    },
  ]),
);

const fakeVerify: TokenVerifier = async (token) => {
  const identity = identities[token];
  if (!identity) throw new Error('unknown token');
  return identity;
};

export const app = createApp({
  allowedOrigins: ['http://localhost:4200'],
  version: 'test',
  verifyToken: fakeVerify,
});

export const as = (who: Person) => ({ Authorization: `Bearer ${who}.token.sig` });

/** Starts an in-memory MongoDB; returns a function that stops it. */
export async function startDb(): Promise<() => Promise<void>> {
  const mongo = await MongoMemoryServer.create();
  await connectDb(mongo.getUri());
  await Promise.all([UserModel.init(), TripModel.init(), InviteModel.init()]);
  return async () => {
    await disconnectDb();
    await mongo.stop();
  };
}

export async function resetDb(): Promise<void> {
  await Promise.all([
    UserModel.deleteMany({}),
    TripModel.deleteMany({}),
    InviteModel.deleteMany({}),
  ]);
}

/** Signs a person in for the first time; returns their user id. */
export async function signUp(who: Person, homeCountry?: string): Promise<string> {
  const me = await request(app).get('/me').set(as(who));
  if (homeCountry) await request(app).patch('/me').set(as(who)).send({ homeCountry });
  return me.body.id as string;
}

export async function createTrip(who: Person, body: object = { destination: 'VN' }): Promise<Trip> {
  const res = await request(app).post('/trips').set(as(who)).send(body);
  expect(res.status).toBe(201);
  return res.body as Trip;
}

export { fakeVerify };
