import express, { type Router } from 'express';
import { getHealth } from '../services/health.service.ts';

export function healthRouter(version: string): Router {
  const router = express.Router();

  router.get('/', async (_req, res) => {
    const health = await getHealth(version);
    res.status(health.status === 'ok' ? 200 : 503).json(health);
  });

  return router;
}
