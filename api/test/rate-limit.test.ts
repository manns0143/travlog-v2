import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.ts';
import { fakeVerify } from './support/setup.ts';

function appWithLimits(perMinute: number, writesPerMinute: number) {
  let now = 1_000_000;
  const app = createApp({
    allowedOrigins: ['http://localhost:4200'],
    version: 'test',
    verifyToken: fakeVerify,
    rateLimits: { perMinute, writesPerMinute, now: () => now },
  });
  return { app, later: (ms: number) => (now += ms) };
}

// No sign-in on purpose: the limit applies before sign-in is checked, so these answer 401
describe('rate limits', () => {
  it('refuses a device that sends too many requests in a minute, with a wait time', async () => {
    const { app } = appWithLimits(3, 100);
    for (let i = 0; i < 3; i++) {
      const res = await request(app).get('/me');
      expect(res.status).toBe(401);
      expect(res.headers['ratelimit-remaining']).toBe(String(2 - i));
    }
    const blocked = await request(app).get('/me');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('starts counting again after the minute', async () => {
    const { app, later } = appWithLimits(1, 100);
    expect((await request(app).get('/me')).status).toBe(401);
    expect((await request(app).get('/me')).status).toBe(429);
    later(60_000);
    expect((await request(app).get('/me')).status).toBe(401);
  });

  it('has a smaller limit for changes than for reads', async () => {
    const { app } = appWithLimits(100, 2);
    expect((await request(app).post('/trips').send({})).status).toBe(401);
    expect((await request(app).post('/trips').send({})).status).toBe(401);
    expect((await request(app).post('/trips').send({})).status).toBe(429);
    expect((await request(app).get('/trips')).status).toBe(401); // reads still fine
  });

  it('never limits the health check', async () => {
    const { app } = appWithLimits(1, 1);
    for (let i = 0; i < 5; i++) {
      const res = await request(app).get('/health');
      expect(res.status).not.toBe(429);
    }
  });
});
