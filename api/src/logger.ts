import { pino, type LoggerOptions } from 'pino';

/** Never write sign-in tokens or cookies to the logs. */
export const redact: LoggerOptions['redact'] = {
  paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
  censor: '[redacted]',
};

const pretty = process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact,
  ...(pretty ? { transport: { target: 'pino-pretty' } } : {}),
});
