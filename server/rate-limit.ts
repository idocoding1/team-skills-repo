import type { NextFunction, Request, Response } from 'express';

export interface RateLimit {
  /** Requests allowed per window, per client. */
  max: number;
  windowMs: number;
}

/**
 * A fixed-window limit per client IP, kept in memory. On Netlify each function instance keeps its
 * own counts, so this slows down a flood rather than enforcing an exact number.
 */
export function rateLimit({ max, windowMs }: RateLimit) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    const key = clientIp(req);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now)
      hits.set(key, (entry = { count: 0, resetAt: now + windowMs }));
    if (++entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return void res
        .status(429)
        .json({ detail: 'Too many sign-in attempts. Wait a minute and try again.' });
    }
    next();
  };
}

/**
 * Netlify sets x-nf-client-connection-ip itself (a client cannot forge it); X-Forwarded-For can be
 * written by anyone, so it is not used.
 */
function clientIp(req: Request): string {
  return req.get('x-nf-client-connection-ip') ?? req.socket.remoteAddress ?? 'unknown';
}
