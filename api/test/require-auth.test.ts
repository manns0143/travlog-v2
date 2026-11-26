import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { TokenVerifier, VerifiedIdentity } from '../src/auth/identity.ts';
import { getIdentity, requireAuth } from '../src/middleware/require-auth.ts';

const alice: VerifiedIdentity = {
  uid: 'alice-uid',
  email: 'alice@example.com',
  name: 'Alice',
  picture: null,
};

const GOOD_TOKEN = 'aaa.bbb.ccc';

/** A tiny app with one protected route, so we test the middleware on its own. */
function makeApp(verify: TokenVerifier) {
  const app = express();
  app.get('/private', requireAuth(verify), (req, res) => {
    res.json({ uid: getIdentity(req).uid });
  });
  return app;
}

describe('requireAuth', () => {
  it('returns 401 when there is no Authorization header', async () => {
    const verify = vi.fn<TokenVerifier>();
    const res = await request(makeApp(verify)).get('/private');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthenticated' });
    expect(verify).not.toHaveBeenCalled();
  });

  it('returns 401 for a header that is not "Bearer <jwt>"', async () => {
    const verify = vi.fn<TokenVerifier>();
    const res = await request(makeApp(verify)).get('/private').set('Authorization', 'Basic abc');
    expect(res.status).toBe(401);
    expect(verify).not.toHaveBeenCalled();
  });

  it('returns 401 when the verifier rejects the token', async () => {
    const verify = vi.fn<TokenVerifier>().mockRejectedValue(new Error('expired'));
    const res = await request(makeApp(verify))
      .get('/private')
      .set('Authorization', `Bearer ${GOOD_TOKEN}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'invalid_token' });
  });

  it('lets a valid token through and exposes the identity', async () => {
    const verify = vi.fn<TokenVerifier>().mockResolvedValue(alice);
    const res = await request(makeApp(verify))
      .get('/private')
      .set('Authorization', `Bearer ${GOOD_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ uid: 'alice-uid' });
    expect(verify).toHaveBeenCalledWith(GOOD_TOKEN);
  });
});
