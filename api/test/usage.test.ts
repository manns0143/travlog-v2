import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { HttpError } from '../src/errors.ts';
import { UsageModel } from '../src/models/usage.model.ts';
import { consume, dayPeriod, monthPeriod } from '../src/services/usage.service.ts';
import { LIMITS } from '../src/usage/limits.ts';
import { startDb } from './support/setup.ts';

const NOW = new Date('2026-11-27T10:00:00Z');
const BIKE_DAILY = LIMITS.routeBike.perUserPerDay; // 40
const BIKE_MONTHLY = LIMITS.routeBike.globalPerMonth; // 900

/** Runs consume() and returns the error code, or 'ok'. */
async function attempt(userId: string, now = NOW, kind = 'routeBike' as const): Promise<string> {
  try {
    await consume(userId, kind, now);
    return 'ok';
  } catch (err) {
    if (err instanceof HttpError) return err.code;
    throw err;
  }
}

async function count(scope: string, period: string, kind = 'routeBike'): Promise<number> {
  const doc = await UsageModel.findOne({ scope, kind, period }).lean();
  return doc?.n ?? 0;
}

describe('usage limits', () => {
  let stopDb: () => Promise<void>;

  beforeAll(async () => {
    stopDb = await startDb();
    await UsageModel.init();
  });

  afterAll(async () => {
    await stopDb();
  });

  beforeEach(async () => {
    await UsageModel.deleteMany({});
  });

  it('allows a person up to their daily limit, then refuses', async () => {
    for (let i = 0; i < BIKE_DAILY; i++) expect(await attempt('alice')).toBe('ok');
    expect(await attempt('alice')).toBe('daily_limit_reached');
    expect(await count('user:alice', '2026-11-27')).toBe(BIKE_DAILY);
  });

  it('counts each person separately', async () => {
    for (let i = 0; i < BIKE_DAILY; i++) await attempt('alice');
    expect(await attempt('alice')).toBe('daily_limit_reached');
    expect(await attempt('bob')).toBe('ok');
  });

  it('counts each kind separately', async () => {
    for (let i = 0; i < BIKE_DAILY; i++) await attempt('alice');
    expect(await attempt('alice', NOW, 'routeBike')).toBe('daily_limit_reached');
    await expect(consume('alice', 'route', NOW)).resolves.toBeUndefined();
  });

  it('resets the daily limit at midnight UTC', async () => {
    const lastSecond = new Date('2026-11-30T23:59:59Z');
    const nextDay = new Date('2026-12-01T00:00:00Z');
    expect(dayPeriod(lastSecond)).toBe('2026-11-30');
    expect(monthPeriod(nextDay)).toBe('2026-12');

    for (let i = 0; i < BIKE_DAILY; i++) await attempt('alice', lastSecond);
    expect(await attempt('alice', lastSecond)).toBe('daily_limit_reached');
    expect(await attempt('alice', nextDay)).toBe('ok');
  });

  it('pauses for everyone at the monthly cap, without using up the person’s day', async () => {
    await UsageModel.create({
      scope: 'global',
      kind: 'routeBike',
      period: '2026-11',
      n: BIKE_MONTHLY,
      expiresAt: new Date('2027-01-01'),
    });

    expect(await attempt('alice')).toBe('paused_until_next_month');
    expect(await count('user:alice', '2026-11-27')).toBe(0); // refunded
    expect(await count('global', '2026-11')).toBe(BIKE_MONTHLY); // never went over
  });

  it('never lets more through than the limit when requests arrive at the same time', async () => {
    const results = await Promise.all(Array.from({ length: 60 }, () => attempt('alice')));
    expect(results.filter((r) => r === 'ok')).toHaveLength(BIKE_DAILY);
    expect(results.filter((r) => r === 'daily_limit_reached')).toHaveLength(60 - BIKE_DAILY);
    expect(await count('user:alice', '2026-11-27')).toBe(BIKE_DAILY);
    expect(await count('global', '2026-11')).toBe(BIKE_DAILY);
  });

  it('cleans up old counters by itself (TTL index)', async () => {
    const indexes = await UsageModel.collection.indexes();
    expect(
      indexes.some((index) => index.key['expiresAt'] === 1 && index.expireAfterSeconds === 0),
    ).toBe(true);
  });
});
