import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { TokenVerifier } from './auth/identity.ts';
import { logger } from './logger.ts';
import { healthRouter } from './routes/health.routes.ts';
import { meRouter } from './routes/me.routes.ts';

export interface AppOptions {
  allowedOrigins: string[];
  version: string;
  /** Checks sign-in tokens. Real Firebase in production, a fake in tests. */
  verifyToken: TokenVerifier;
}

/** Builds the Express app without connecting to a DB or opening a port, so tests can use it directly. */
export function createApp({ allowedOrigins, version, verifyToken }: AppOptions): Express {
  const app = express();

  app.set('trust proxy', 1); // Render sits in front of us as a proxy
  app.use(helmet());
  app.use(cors({ origin: allowedOrigins }));
  app.use(express.json({ limit: '100kb' }));
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );

  app.use('/health', healthRouter(version));
  app.use('/me', meRouter(verifyToken));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'not_found' });
  });

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    req.log.error({ err }, 'unhandled error');
    res.status(500).json({ error: 'internal' });
  });

  return app;
}
