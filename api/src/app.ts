import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { TokenVerifier } from './auth/identity.ts';
import { HttpError } from './errors.ts';
import type { GoogleApi } from './google/google-api.ts';
import { logger } from './logger.ts';
import { directionsRouter } from './routes/directions.routes.ts';
import { healthRouter } from './routes/health.routes.ts';
import { invitesRouter } from './routes/invites.routes.ts';
import { linesRouter } from './routes/lines.routes.ts';
import { mapsRouter } from './routes/maps.routes.ts';
import { meRouter } from './routes/me.routes.ts';
import { placesRouter } from './routes/places.routes.ts';
import { tripsRouter } from './routes/trips.routes.ts';
import { rateLimit } from './middleware/rate-limit.ts';
import { randomUUID } from 'node:crypto';
import { reportError } from './sentry.ts';

export interface AppOptions {
  allowedOrigins: string[];
  version: string;
  /** Checks sign-in tokens. Real Firebase in production, a fake in tests. */
  verifyToken: TokenVerifier;
  /** Google calls. Real in production, a fake in tests, absent = map features answer 503. */
  google?: GoogleApi;
  googleBrowserKey?: string;
  /** Per-device request limits. Absent = off (most tests). */
  rateLimits?: { perMinute: number; writesPerMinute: number; now?: () => number };
}

/** Builds the Express app without connecting to a DB or opening a port, so tests can use it directly. */
export function createApp({
  allowedOrigins,
  version,
  verifyToken,
  google,
  googleBrowserKey,
  rateLimits,
}: AppOptions): Express {
  const app = express();

  app.set('trust proxy', 1); // Render sits in front of us as a proxy
  app.use(helmet());
  app.use(cors({ origin: allowedOrigins, exposedHeaders: ['X-Request-Id', 'Retry-After'] }));
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/health' },
      // Reuse the caller's id if it looks sane (e.g. from a proxy), else make one
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
    }),
  );
  if (rateLimits) {
    const notHealth = (req: Request) => !req.path.startsWith('/health');
    const isWrite = (req: Request) => !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    app.use(
      rateLimit({
        max: rateLimits.perMinute,
        windowMs: 60_000,
        applies: notHealth,
        now: rateLimits.now,
      }),
    );
    app.use(
      rateLimit({
        max: rateLimits.writesPerMinute,
        windowMs: 60_000,
        applies: (req) => notHealth(req) && isWrite(req),
        now: rateLimits.now,
      }),
    );
  }
  app.use(express.json({ limit: '100kb' }));

  app.use('/health', healthRouter(version));
  app.use('/me', meRouter(verifyToken));
  app.use('/trips', tripsRouter(verifyToken));
  app.use('/invites', invitesRouter(verifyToken));
  app.use('/places', placesRouter(verifyToken, google));
  app.use('/routes', directionsRouter(verifyToken, google));
  app.use('/lines', linesRouter(verifyToken, google));
  app.use('/maps', mapsRouter(verifyToken, googleBrowserKey));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'not_found' });
  });

  // One place that turns every error into a JSON reply
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({
        error: err.code,
        ...(err.message !== err.code ? { message: err.message } : {}),
        ...(err.details !== undefined ? { issues: err.details } : {}),
      });
      return;
    }

    const type = (err as { type?: unknown }).type;
    if (type === 'entity.parse.failed') {
      res.status(400).json({ error: 'invalid_json' });
      return;
    }
    if (type === 'entity.too.large') {
      res.status(413).json({ error: 'body_too_large' });
      return;
    }

    req.log.error({ err }, 'unhandled error');
    reportError(err, String(req.id)); // Task 2 (error tracking)
    res.status(500).json({ error: 'internal', requestId: String(req.id) });
  });

  return app;
}
