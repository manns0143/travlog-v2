import type { HealthResponse } from '@travlog/shared';
import { pingDb } from '../db.ts';

export async function getHealth(version: string): Promise<HealthResponse> {
  const dbUp = await pingDb();
  return {
    status: dbUp ? 'ok' : 'degraded',
    db: dbUp ? 'up' : 'down',
    uptimeSec: Math.round(process.uptime()),
    version,
  };
}
