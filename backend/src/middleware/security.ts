import cors from 'cors';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { hasDangerousMongoOperators } from '../utils/sanitize.js';

const allowedOrigins = env.CORS_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('CORS_ORIGIN_DENIED'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'Idempotency-Key'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Retry-After'],
  maxAge: 600,
});

export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://js.stripe.com'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https://images.unsplash.com'],
      connectSrc: ["'self'", 'https://api.stripe.com', ...allowedOrigins],
      frameSrc: ['https://js.stripe.com', 'https://hooks.stripe.com'],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
  hsts:
    env.NODE_ENV === 'production'
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

export function extraSecurityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=(self "https://js.stripe.com")',
  );
  next();
}

export function enforceHttpsInProduction(req: Request, res: Response, next: NextFunction): void {
  if (env.NODE_ENV === 'production' && env.TRUST_PROXY) {
    const proto = req.headers['x-forwarded-proto'];
    if (proto && proto !== 'https') {
      res.status(403).json({
        error: { code: 'HTTPS_REQUIRED', message: 'HTTPS is required in production.' },
      });
      return;
    }
  }
  next();
}

export function noSqlSanitizeGuard(req: Request, res: Response, next: NextFunction): void {
  if (
    hasDangerousMongoOperators(req.body) ||
    hasDangerousMongoOperators(req.query) ||
    hasDangerousMongoOperators(req.params)
  ) {
    res.status(400).json({
      error: { code: 'INVALID_INPUT', message: 'Request contains disallowed operator keys.' },
    });
    return;
  }
  next();
}

export function requestTimeoutMiddleware(timeoutMs = 15000) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    res.setTimeout(timeoutMs, () => {
      if (!res.headersSent) {
        res.status(503).json({
          error: { code: 'REQUEST_TIMEOUT', message: 'The request took too long to process.' },
        });
      }
    });
    next();
  };
}
