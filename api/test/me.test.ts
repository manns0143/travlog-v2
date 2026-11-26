import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Me } from '@travlog/shared';
import type { TokenVerifier, VerifiedIdentity } from '../src/auth/identity.ts';
import { createApp } from '../src/app.ts';
import { connectDb, disconnectDb } from '../src/db.ts';
import { UserModel } from '../src/models/user.model.ts';

const ALICE = 'alice.token.sig';
const BOB = 'bob.token.sig';

const identities: Record<string, VerifiedIdentity> = {
  [ALICE]: {
    uid: 'alice-uid',
    email: 'alice@example.com',
    name: 'Alice Fernandes',
    picture: 'https://example.com/alice.png',
  },
  [BOB]: { uid: 'bob-uid', email: 'bob@example.com', name: null, picture: null },
};

// Fake sign-in check: knows exactly two tokens, rejects everything else
const fakeVerify: TokenVerifier = async (token) => {
  const identity = identities[token];
  if (!identity) throw new Error('unknown token');
  return identity;
};

const app = createApp({
  allowedOrigins: ['http://localhost:4200'],
  version: 'test',
  verifyToken: fakeVerify,
});

const as = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('/me', () => {
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await connectDb(mongo.getUri());
    await UserModel.init(); // build the unique index before tests rely on it
  });

  afterAll(async () => {
    await disconnectDb();
    await mongo.stop();
  });

  beforeEach(async () => {
    await UserModel.deleteMany({});
  });

  it('rejects requests without a sign-in token', async () => {
    expect((await request(app).get('/me')).status).toBe(401);
    expect((await request(app).patch('/me').send({ homeCountry: 'IN' })).status).toBe(401);
  });

  it('creates the user on first visit using the Google name', async () => {
    const res = await request(app).get('/me').set(as(ALICE));
    expect(res.status).toBe(200);
    expect(res.body as Me).toMatchObject({
      name: 'Alice Fernandes',
      email: 'alice@example.com',
      photoUrl: 'https://example.com/alice.png',
      homeCountry: null,
    });
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('falls back to the email name when Google gives no name', async () => {
    const res = await request(app).get('/me').set(as(BOB));
    expect(res.body.name).toBe('bob');
  });

  it('returns the same user on later visits', async () => {
    const first = await request(app).get('/me').set(as(ALICE));
    const second = await request(app).get('/me').set(as(ALICE));
    expect(second.body.id).toBe(first.body.id);
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('creates only one user when two first visits happen at the same time', async () => {
    const [a, b] = await Promise.all([
      request(app).get('/me').set(as(ALICE)),
      request(app).get('/me').set(as(ALICE)),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.id).toBe(b.body.id);
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('sets the home country, accepting lower case', async () => {
    const res = await request(app).patch('/me').set(as(ALICE)).send({ homeCountry: 'in' });
    expect(res.status).toBe(200);
    expect(res.body.homeCountry).toBe('IN');

    const again = await request(app).get('/me').set(as(ALICE));
    expect(again.body.homeCountry).toBe('IN');
  });

  it('renames the user, trimming spaces', async () => {
    const res = await request(app).patch('/me').set(as(ALICE)).send({ name: '  Mann  ' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Mann');
  });

  it('rejects an unknown country code', async () => {
    const res = await request(app).patch('/me').set(as(ALICE)).send({ homeCountry: 'XX' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_body');
    expect(res.body.issues[0].path).toBe('homeCountry');
  });

  it('rejects unknown fields (no sneaking in other data)', async () => {
    const res = await request(app)
      .patch('/me')
      .set(as(ALICE))
      .send({ homeCountry: 'IN', firebaseUid: 'someone-else' });
    expect(res.status).toBe(400);
  });

  it('rejects an empty update', async () => {
    const res = await request(app).patch('/me').set(as(ALICE)).send({});
    expect(res.status).toBe(400);
  });

  it('rejects a name longer than 60 characters', async () => {
    const res = await request(app)
      .patch('/me')
      .set(as(ALICE))
      .send({ name: 'x'.repeat(61) });
    expect(res.status).toBe(400);
  });

  it("does not let one user's change affect another user", async () => {
    await request(app).patch('/me').set(as(ALICE)).send({ homeCountry: 'IN' });
    const bob = await request(app).get('/me').set(as(BOB));
    expect(bob.body.homeCountry).toBeNull();
  });
});
