import { HttpError } from '../errors.ts';
import { decrement, incrementIfBelow } from '../repositories/usage.repository.ts';
import { LIMITS, USAGE_LABELS, type UsageKind } from '../usage/limits.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** '2026-11-27' (UTC) */
export const dayPeriod = (now: Date): string => now.toISOString().slice(0, 10);

/** '2026-11' (UTC) */
export const monthPeriod = (now: Date): string => now.toISOString().slice(0, 7);

/**
 * Counts one Google call for this user, or throws 429 if a limit is reached:
 * first the person's daily limit, then everyone's monthly cap.
 */
export async function consume(userId: string, kind: UsageKind, now = new Date()): Promise<void> {
  const limit = LIMITS[kind];
  const label = USAGE_LABELS[kind];
  const mine = { scope: `user:${userId}`, kind, period: dayPeriod(now) };
  const everyone = { scope: 'global', kind, period: monthPeriod(now) };

  const underDaily = await incrementIfBelow(
    mine,
    limit.perUserPerDay,
    new Date(now.getTime() + 2 * DAY_MS),
  );
  if (!underDaily) {
    throw new HttpError(
      429,
      'daily_limit_reached',
      `You’ve used today’s ${label} allowance. It resets at midnight UTC.`,
    );
  }

  const underMonthly = await incrementIfBelow(
    everyone,
    limit.globalPerMonth,
    new Date(now.getTime() + 40 * DAY_MS),
  );
  if (!underMonthly) {
    await decrement(mine); // the call won't happen, so don't count it against this person
    throw new HttpError(
      429,
      'paused_until_next_month',
      `To keep Travlog free, ${label} is paused for everyone until the 1st of next month.`,
    );
  }
}
