import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, as, createTrip, resetDb, signUp, startDb } from './support/setup.ts';

/**
 * Whatever a client sends, the API answers with a clear 4xx, never a 500.
 * A 500 would mean unchecked input reached the database or our code.
 */
describe('validation audit', () => {
  let stopDb: () => Promise<void>;
  let tripId: string;

  beforeAll(async () => {
    stopDb = await startDb();
  });

  afterAll(async () => {
    await stopDb();
  });

  beforeEach(async () => {
    await resetDb();
    await signUp('alice', 'IN');
    tripId = (await createTrip('alice')).id;
  });

  const BAD_IDS = ['nope', '123', '../etc', 'a'.repeat(24), '{"$gt":""}', '%00', 'z'.repeat(300)];

  it('answers broken ids in any URL with 4xx, never 500', async () => {
    const urls = (bad: string) => {
      const b = encodeURIComponent(bad);
      return [
        ['get', `/trips/${b}`],
        ['patch', `/trips/${b}`],
        ['get', `/trips/${tripId}/stops`],
        ['patch', `/trips/${tripId}/stops/${b}`],
        ['delete', `/trips/${tripId}/stops/${b}`],
        ['patch', `/trips/${tripId}/pins/${b}`],
        ['delete', `/trips/${tripId}/pins/${b}`],
        ['post', `/trips/${tripId}/pins/${b}/restore`],
        ['patch', `/trips/${tripId}/notes/${b}`],
        ['delete', `/trips/${tripId}/notes/${b}`],
        ['post', `/trips/${tripId}/notes/${b}/items`],
        ['patch', `/trips/${tripId}/notes/${b}/items/${b}`],
        ['delete', `/trips/${tripId}/notes/${b}/items/${b}`],
        ['delete', `/trips/${tripId}/members/${b}`],
        ['get', `/lines/${b}?date=2026-11-07`],
        ['get', `/lines/${tripId}?date=${b}`],
      ] as const;
    };

    const failures: string[] = [];
    for (const bad of BAD_IDS) {
      for (const [method, url] of urls(bad)) {
        const res = await request(app)[method](url).set(as('alice')).send({ text: 'x', name: 'x' });
        if (res.status >= 500) failures.push(`${method.toUpperCase()} ${url} → ${res.status}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('refuses junk and injection-style bodies with 400, never 500', async () => {
    const JUNK: unknown[] = [
      null,
      [],
      'text',
      42,
      { $gt: '' },
      { name: { $ne: null } },
      { name: ['a', 'b'] },
      { destination: { $regex: '.*' } },
      { location: { lat: 'north', lng: 999 } },
      { date: { $gt: '2026-01-01' } },
      { text: 'x'.repeat(10_000) },
    ];
    const targets = [
      ['post', '/trips'],
      ['patch', `/trips/${tripId}`],
      ['post', `/trips/${tripId}/stops`],
      ['post', `/trips/${tripId}/pins`],
      ['post', `/trips/${tripId}/notes`],
      ['patch', '/me'],
      ['post', '/invites/lookup'],
    ] as const;

    const failures: string[] = [];
    for (const body of JUNK) {
      for (const [method, url] of targets) {
        const call = request(app)[method](url);
        const res = await call
          .set(as('alice'))
          .set('Content-Type', 'application/json')
          .send(JSON.stringify(body));
        if (res.status >= 500 || res.status < 400) {
          failures.push(
            `${method.toUpperCase()} ${url} ${JSON.stringify(body).slice(0, 40)} → ${res.status}`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('refuses fields it doesn’t know, so nothing can be sneaked in', async () => {
    const sneaky = [
      ['post', '/trips', { destination: 'VN', members: [{ role: 'owner' }] }],
      ['patch', `/trips/${tripId}`, { myRole: 'owner' }],
      [
        'post',
        `/trips/${tripId}/pins`,
        { name: 'x', location: { lat: 1, lng: 1 }, createdBy: 'someone' },
      ],
      ['patch', '/me', { email: 'boss@example.com' }],
    ] as const;
    for (const [method, url, body] of sneaky) {
      const res = await request(app)[method](url).set(as('alice')).send(body);
      expect(res.status, `${method} ${url}`).toBe(400);
    }
  });
});
