import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { CreatedInvite, InviteRole, Trip, TripSummary } from '@travlog/shared';
import { InviteModel } from '../src/models/invite.model.ts';
import { TripModel } from '../src/models/trip.model.ts';
import { app, as, createTrip, resetDb, signUp, startDb, type Person } from './support/setup.ts';

const PEOPLE: Person[] = ['alice', 'bob', 'carol', 'dave'];
const ids = {} as Record<Person, string>;
let trip: Trip;
let stopDb: () => Promise<void>;

beforeAll(async () => {
  stopDb = await startDb();
});

afterAll(async () => {
  await stopDb();
});

beforeEach(async () => {
  await resetDb();
  for (const who of PEOPLE) ids[who] = await signUp(who, 'IN');
  trip = await createTrip('alice', { name: 'Vietnam 2026', destination: 'VN' });
});

const createInviteAs = (who: Person, role: InviteRole = 'editor') =>
  request(app).post(`/trips/${trip.id}/invites`).set(as(who)).send({ role });

async function newInvite(role: InviteRole = 'editor'): Promise<CreatedInvite> {
  const res = await createInviteAs('alice', role);
  expect(res.status).toBe(201);
  return res.body as CreatedInvite;
}

const lookup = (who: Person, token: string) =>
  request(app).post('/invites/lookup').set(as(who)).send({ token });

const accept = (who: Person, token: string) =>
  request(app).post('/invites/accept').set(as(who)).send({ token });

async function join(who: Person, role: InviteRole = 'editor'): Promise<void> {
  const { token } = await newInvite(role);
  expect((await accept(who, token)).status).toBe(200);
}

async function memberCount(): Promise<number> {
  const saved = await TripModel.findById(trip.id).lean();
  return saved?.members.length ?? 0;
}

/** Right format, but never issued. */
const unknownToken = Buffer.alloc(32, 7).toString('base64url');

describe('invite links', () => {
  it('creates a link and stores only a hash of its token', async () => {
    const res = await createInviteAs('alice', 'editor');
    expect(res.status).toBe(201);
    const invite = res.body as CreatedInvite;
    expect(invite.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const msLeft = Date.parse(invite.expiresAt) - Date.now();
    expect(msLeft).toBeGreaterThan(7 * 86_400_000 - 60_000);
    expect(msLeft).toBeLessThanOrEqual(7 * 86_400_000);

    const stored = await InviteModel.findOne().lean();
    expect(stored?.tokenHash).toBe(createHash('sha256').update(invite.token).digest('hex'));
    expect(JSON.stringify(stored)).not.toContain(invite.token);
  });

  it('lets MongoDB delete expired invites by itself (TTL index)', async () => {
    const indexes = await InviteModel.collection.indexes();
    expect(
      indexes.some((index) => index.key['expiresAt'] === 1 && index.expireAfterSeconds === 0),
    ).toBe(true);
  });

  it('only the owner can create links', async () => {
    await join('bob', 'editor');
    await join('carol', 'viewer');
    expect((await createInviteAs('bob')).status).toBe(403);
    expect((await createInviteAs('carol')).status).toBe(403);
    expect((await createInviteAs('dave')).status).toBe(404); // not a member at all
  });

  it('shows a preview before joining', async () => {
    const { token } = await newInvite('editor');
    const res = await lookup('bob', token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      tripId: trip.id,
      tripName: 'Vietnam 2026',
      destination: 'VN',
      ownerName: 'Alice',
      role: 'editor',
      memberCount: 1,
      myRole: null,
    });
  });

  it('joins with the link’s role, and joining again changes nothing', async () => {
    const { token } = await newInvite('editor');

    const first = await accept('bob', token);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ tripId: trip.id, role: 'editor' });

    const view = await request(app).get(`/trips/${trip.id}`).set(as('bob'));
    expect(view.body.myRole).toBe('editor');

    const again = await accept('bob', token);
    expect(again.body.role).toBe('editor');
    expect(await memberCount()).toBe(2);
  });

  it('adds someone only once when they tap Join twice at the same time', async () => {
    const { token } = await newInvite('viewer');
    const [a, b] = await Promise.all([accept('bob', token), accept('bob', token)]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(await memberCount()).toBe(2);
  });

  it('never downgrades the owner who opens their own link', async () => {
    const { token } = await newInvite('viewer');
    const res = await accept('alice', token);
    expect(res.body.role).toBe('owner');
    expect(await memberCount()).toBe(1);
  });

  it('a cancelled link stops working; only the owner can cancel', async () => {
    await join('carol', 'editor');
    const invite = await newInvite();

    const byEditor = await request(app)
      .delete(`/trips/${trip.id}/invites/${invite.id}`)
      .set(as('carol'));
    expect(byEditor.status).toBe(403);

    const byOwner = await request(app)
      .delete(`/trips/${trip.id}/invites/${invite.id}`)
      .set(as('alice'));
    expect(byOwner.status).toBe(204);

    expect((await lookup('bob', invite.token)).body.error).toBe('invite_invalid');
    expect((await accept('bob', invite.token)).status).toBe(404);

    const again = await request(app)
      .delete(`/trips/${trip.id}/invites/${invite.id}`)
      .set(as('alice'));
    expect(again.status).toBe(404);
  });

  it('an expired link stops working', async () => {
    const { token } = await newInvite();
    await InviteModel.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await lookup('bob', token);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('invite_invalid');
  });

  it('a link to a deleted trip stops working', async () => {
    const { token } = await newInvite();
    await request(app).delete(`/trips/${trip.id}`).set(as('alice'));
    expect((await lookup('bob', token)).status).toBe(404);
  });

  it('lists active links without ever revealing tokens', async () => {
    await newInvite('editor');
    await newInvite('viewer');
    const third = await newInvite('viewer');
    await request(app).delete(`/trips/${trip.id}/invites/${third.id}`).set(as('alice'));

    const res = await request(app).get(`/trips/${trip.id}/invites`).set(as('alice'));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    for (const item of res.body as object[]) {
      expect(Object.keys(item).sort()).toEqual(['createdAt', 'expiresAt', 'id', 'role']);
    }
  });

  it('allows at most 10 active links per trip', async () => {
    for (let i = 0; i < 10; i++) await newInvite();
    const eleventh = await createInviteAs('alice');
    expect(eleventh.status).toBe(409);
    expect(eleventh.body.error).toBe('too_many_invites');
  });

  it('refuses new people once a trip has 50 members', async () => {
    const extras = Array.from({ length: 48 }, () => ({
      userId: new mongoose.Types.ObjectId(),
      role: 'viewer',
      joinedAt: new Date(),
    }));
    await TripModel.updateOne({ _id: trip.id }, { $push: { members: { $each: extras } } });

    const { token } = await newInvite('viewer');
    expect((await accept('bob', token)).status).toBe(200); // 50th person
    const full = await accept('carol', token);
    expect(full.status).toBe(409);
    expect(full.body.error).toBe('trip_full');
  });

  it('rejects malformed tokens and unknown tokens', async () => {
    expect((await lookup('bob', 'abc')).status).toBe(400);
    const unknown = await lookup('bob', unknownToken);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error).toBe('invite_invalid');
  });
});

describe('members', () => {
  it('the owner can change a role, and it takes effect immediately', async () => {
    await join('bob', 'editor');

    const res = await request(app)
      .patch(`/trips/${trip.id}/members/${ids.bob}`)
      .set(as('alice'))
      .send({ role: 'viewer' });
    expect(res.status).toBe(200);
    expect((res.body as Trip).members.find((m) => m.userId === ids.bob)?.role).toBe('viewer');

    const edit = await request(app).patch(`/trips/${trip.id}`).set(as('bob')).send({ name: 'x' });
    expect(edit.status).toBe(403);
  });

  it('guards role changes', async () => {
    await join('bob', 'editor');
    await join('carol', 'viewer');
    const change = (who: Person, userId: string, role: string) =>
      request(app).patch(`/trips/${trip.id}/members/${userId}`).set(as(who)).send({ role });

    expect((await change('alice', ids.alice, 'viewer')).body.error).toBe('cannot_change_owner');
    expect((await change('bob', ids.carol, 'editor')).status).toBe(403); // editors can't
    expect((await change('alice', ids.dave, 'editor')).status).toBe(404); // not a member
    expect((await change('alice', ids.bob, 'owner')).status).toBe(400); // can't make owners
  });

  it('the owner can remove someone, who then loses access', async () => {
    await join('bob', 'editor');
    const res = await request(app).delete(`/trips/${trip.id}/members/${ids.bob}`).set(as('alice'));
    expect(res.status).toBe(204);

    expect((await request(app).get(`/trips/${trip.id}`).set(as('bob'))).status).toBe(404);
    const list = await request(app).get('/trips').set(as('bob'));
    expect(list.body as TripSummary[]).toEqual([]);
  });

  it('members can leave; the owner cannot; editors cannot remove others', async () => {
    await join('bob', 'editor');
    await join('carol', 'viewer');
    await join('dave', 'viewer');
    const remove = (who: Person, userId: string) =>
      request(app).delete(`/trips/${trip.id}/members/${userId}`).set(as(who));

    expect((await remove('carol', ids.carol)).status).toBe(204); // leaving
    expect((await remove('alice', ids.alice)).body.error).toBe('owner_cannot_leave');
    expect((await remove('bob', ids.dave)).status).toBe(403);
    expect(await memberCount()).toBe(3);
  });
});
