import type { Request, RequestHandler } from 'express';

export interface RateLimitOptions {
  /** Requests allowed per window, per client */
  max: number;
  windowMs: number;
  /** Which requests count (default: all) */
  applies?: (req: Request) => boolean;
  /** Replaceable in tests */
  now?: () => number;
}

interface Window {
  start: number;
  count: number;
}

/**
 * A fixed-window limit per client IP, kept in memory.
 * Fine for one server (Render free runs one); several servers would need a shared store (e.g. Redis).
 */
export function rateLimit({
  max,
  windowMs,
  applies = () => true,
  now = Date.now,
}: RateLimitOptions): RequestHandler {
  const windows = new Map<string, Window>();
  let lastSweep = now();

  return (req, res, next) => {
    if (!applies(req)) return next();

    const t = now();
    // Forget finished windows now and then, so memory stays small
    if (t - lastSweep > windowMs) {
      for (const [key, w] of windows) if (t - w.start >= windowMs) windows.delete(key);
      lastSweep = t;
    }

    const key = req.ip ?? 'unknown';
    let w = windows.get(key);
    if (!w || t - w.start >= windowMs) {
      w = { start: t, count: 0 };
      windows.set(key, w);
    }
    w.count++;

    const resetSeconds = Math.max(1, Math.ceil((w.start + windowMs - t) / 1000));
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - w.count)));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (w.count > max) {
      res.setHeader('Retry-After', String(resetSeconds));
      res.status(429).json({
        error: 'too_many_requests',
        message: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }
    next();
  };
}
