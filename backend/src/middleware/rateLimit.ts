import type { NextFunction, Request, Response } from 'express';
import { getRedis } from '../config/redis.js';
import { emitSecurityAlert } from '../config/logger.js';

export interface RateLimitOptions {
  keyPrefix: string;
  windowSeconds: number;
  maxRequests: number;
  keyFn?: (req: Request) => string;
}

export function rateLimit(options: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const redis = getRedis();
      const identity = options.keyFn ? options.keyFn(req) : req.ip || 'unknown';
      const bucketKey = `rl:${options.keyPrefix}:${identity}`;

      const count = await redis.incr(bucketKey);
      if (count === 1) {
        await redis.expire(bucketKey, options.windowSeconds);
      }

      let ttl = await redis.ttl(bucketKey);
      if (ttl < 0) ttl = options.windowSeconds;

      const remaining = Math.max(0, options.maxRequests - count);
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));

      if (count > options.maxRequests) {
        res.setHeader('Retry-After', String(ttl));
        if (count === options.maxRequests + 1 || count % 25 === 0) {
          void emitSecurityAlert('RATE_LIMIT_EXCEEDED', {
            prefix: options.keyPrefix,
            ip: req.ip,
            path: req.originalUrl,
            count,
          });
        }
        res.status(429).json({
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests. Please wait before trying again.',
          },
        });
        return;
      }

      next();
    } catch {
      // Fail-open on transient Redis failure to preserve availability, while logging
      next();
    }
  };
}
