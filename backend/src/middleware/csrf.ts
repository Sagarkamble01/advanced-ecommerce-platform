import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { generateOpaqueToken, signHmac, timingSafeEqualHex } from '../utils/crypto.js';

export const CSRF_COOKIE_NAME = 'ml_csrf';
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const ALLOWED_ORIGINS = new Set(
  env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean),
);

export function createCsrfTokenPair(): string {
  const raw = generateOpaqueToken(24);
  const sig = signHmac(raw, env.CSRF_SECRET);
  return `${raw}.${sig}`;
}

export function verifyCsrfTokenPair(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [raw, sig] = parts;
  if (!raw || !sig) return false;
  const expected = signHmac(raw, env.CSRF_SECRET);
  return timingSafeEqualHex(sig, expected);
}

export function setCsrfCookie(res: Response, token: string): void {
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    next();
    return;
  }

  // Stripe webhook verifies authenticity via Stripe-Signature HMAC over raw body
  if (req.originalUrl.startsWith('/api/v1/webhooks/stripe')) {
    next();
    return;
  }

  const origin = req.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    res.status(403).json({
      error: { code: 'CSRF_ORIGIN_MISMATCH', message: 'Request origin is not permitted.' },
    });
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const headerToken = req.get('x-csrf-token');

  if (
    !cookieToken ||
    !headerToken ||
    !timingSafeEqualHex(cookieToken, headerToken) ||
    !verifyCsrfTokenPair(cookieToken)
  ) {
    res.status(403).json({
      error: { code: 'CSRF_INVALID', message: 'Invalid or missing CSRF token.' },
    });
    return;
  }

  next();
}
