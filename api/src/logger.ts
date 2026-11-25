import { pino } from 'pino';

const pretty = process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  ...(pretty ? { transport: { target: 'pino-pretty' } } : {}),
});
