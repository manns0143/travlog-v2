import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { HealthResponse } from '@travlog/shared';
import { createApp } from '../src/app.ts';
import { connectDb, disconnectDb } from '../src/db.ts';

const ORIGIN = 'http://localhost:4200';
const app = createApp({
  allowedOrigins: [ORIGIN],
  version: 'test',
  verifyToken: async () => {
    throw new Error('not used in these tests');
  },
});

describe('GET /health', () => {
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
  });

  afterAll(async () => {
    await disconnectDb();
    await mongo.stop();
  });

  // Runs before we connect, so the DB is down
  it('returns 503 and db "down" when the database is not connected', async () => {
    const res = await request(app).get('/health');
    const body = res.body as HealthResponse;
    expect(res.status).toBe(503);
    expect(body.status).toBe('degraded');
    expect(body.db).toBe('down');
  });

  it('returns 200 and db "up" when the database is connected', async () => {
    await connectDb(mongo.getUri());
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up', version: 'test' });
  });
});

describe('app basics', () => {
  it('returns JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'not_found' });
  });

  it('sets security headers', async () => {
    const res = await request(app).get('/nope');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows CORS only for the configured origin', async () => {
    const allowed = await request(app).get('/nope').set('Origin', ORIGIN);
    expect(allowed.headers['access-control-allow-origin']).toBe(ORIGIN);

    const blocked = await request(app).get('/nope').set('Origin', 'https://evil.example');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });
});
