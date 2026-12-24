import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from './support/setup.ts';

describe('request ids', () => {
  it('gives every reply an id, and the browser may read it', async () => {
    const res = await request(app).get('/me').set('Origin', 'http://localhost:4200');
    expect(res.headers['x-request-id']).toMatch(/^[\w-]{8,64}$/);
    expect(res.headers['access-control-expose-headers']).toContain('X-Request-Id');
  });

  it('keeps a sane incoming id and replaces a bad one', async () => {
    const kept = await request(app).get('/me').set('X-Request-Id', 'abc12345-trace');
    expect(kept.headers['x-request-id']).toBe('abc12345-trace');

    const replaced = await request(app)
      .get('/me')
      .set('X-Request-Id', 'bad id with spaces <script>');
    expect(replaced.headers['x-request-id']).not.toContain(' ');
  });
});
