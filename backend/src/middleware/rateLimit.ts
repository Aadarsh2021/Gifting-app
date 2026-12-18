import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import type { AuthenticatedRequest } from './auth';

const MAX_RATE_BUCKETS = 10_000;

/**
 * Derives an isolated rate-limit key per user/caller.
 * Prefers verified `authUserId`, then hashes the full Bearer JWT (never slicing
 * the shared base64 header prefix), and falls back to normalized client IP.
 */
export function resolveRateLimitKey(req: Request): string {
  const authedId = (req as AuthenticatedRequest).authUserId;
  if (authedId) {
    return `user:${authedId}`;
  }
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) {
      const digest = crypto.createHash('sha256').update(token).digest('hex').slice(0, 24);
      return `tok:${digest}`;
    }
  }
  return `ip:${req.ip || req.socket?.remoteAddress || 'anon'}`;
}

export const generalLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: resolveRateLimitKey,
  validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
});

export const strictLimiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: resolveRateLimitKey,
  validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
});

export function perUserLimiter(maxPerMinute: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  const pruneExpired = (now: number) => {
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt < now) {
        buckets.delete(k);
      }
    }
    if (buckets.size >= MAX_RATE_BUCKETS) {
      const toDrop = Math.max(1, Math.floor(MAX_RATE_BUCKETS * 0.25));
      let dropped = 0;
      for (const k of buckets.keys()) {
        buckets.delete(k);
        dropped += 1;
        if (dropped >= toDrop) break;
      }
    }
  };

  return (req: Request, res: Response, next: NextFunction) => {
    const key = resolveRateLimitKey(req);
    const now = Date.now();
    if (buckets.size >= MAX_RATE_BUCKETS) {
      pruneExpired(now);
    }

    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (bucket.count >= maxPerMinute) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }
    bucket.count += 1;
    return next();
  };
}
