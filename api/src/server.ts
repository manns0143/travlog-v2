import { config } from './config.ts';
import { logger } from './logger.ts';
import { connectDb, disconnectDb } from './db.ts';
import { createApp } from './app.ts';
import { createFirebaseVerifier } from './auth/firebase-verifier.ts';
import { createGoogleApi } from './google/google-http.ts';
import { attachLiveSync } from './live/live-sync.ts';
import { initSentry, reportError } from './sentry.ts';

if (!config.googleServerKey || !config.googleBrowserKey) {
  logger.warn('Google keys not set: map features will answer 503');
}

initSentry(process.env.SENTRY_DSN, config.version);
const verifyToken = createFirebaseVerifier(config.firebaseProjectId);

const app = createApp({
  allowedOrigins: config.allowedOrigins,
  version: config.version,
  verifyToken,
  google: config.googleServerKey ? createGoogleApi(config.googleServerKey) : undefined,
  googleBrowserKey: config.googleBrowserKey,
  rateLimits: { perMinute: 300, writesPerMinute: 60 },
});

// Open the port first so the host sees us as "up" quickly; /health says "degraded" until the DB connects.
const server = app.listen(config.port, (err?: Error) => {
  if (err) throw err;
  logger.info(`API listening on port ${config.port}`);
});

// Live updates share the same port as the HTTP API
const live = attachLiveSync(server, { verifyToken, allowedOrigins: config.allowedOrigins });

connectDb(config.mongoUri)
  .then(() => logger.info('MongoDB connected'))
  .catch((err: unknown) => logger.error({ err }, 'MongoDB connection failed'));

async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down`);
  await live.close(); // also closes the HTTP server
  await disconnectDb();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (err) => {
  logger.error({ err }, 'unhandled rejection');
  reportError(err);
});
