import { config } from './config.ts';
import { logger } from './logger.ts';
import { connectDb, disconnectDb } from './db.ts';
import { createApp } from './app.ts';
import { createFirebaseVerifier } from './auth/firebase-verifier.ts';
import { createGoogleApi } from './google/google-http.ts';

if (!config.googleServerKey || !config.googleBrowserKey) {
  logger.warn('Google keys not set: map features will answer 503');
}

const app = createApp({
  allowedOrigins: config.allowedOrigins,
  version: config.version,
  verifyToken: createFirebaseVerifier(config.firebaseProjectId),
  google: config.googleServerKey ? createGoogleApi(config.googleServerKey) : undefined,
  googleBrowserKey: config.googleBrowserKey,
});

// Open the port first so the host sees us as "up" quickly; /health says "degraded" until the DB connects.
const server = app.listen(config.port, (err?: Error) => {
  if (err) throw err;
  logger.info(`API listening on port ${config.port}`);
});

connectDb(config.mongoUri)
  .then(() => logger.info('MongoDB connected'))
  .catch((err: unknown) => logger.error({ err }, 'MongoDB connection failed'));

async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down`);
  server.close();
  await disconnectDb();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
