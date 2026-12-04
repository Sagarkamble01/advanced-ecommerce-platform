import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { User, type UserRole } from '../models/User.js';
import { recordAudit } from '../services/audit.service.js';

export const ACCESS_COOKIE_NAME = 'ml_access';
export const REFRESH_COOKIE_NAME = 'ml_refresh';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  name: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

interface AccessJwtPayload {
  sub: string;
  role: UserRole;
  type: 'access';
}

export function signAccessToken(userId: string, role: UserRole): string {
  return jwt.sign({ sub: userId, role, type: 'access' }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  const secure = env.COOKIE_SECURE || env.NODE_ENV === 'production';
  const base = {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...base,
    path: '/',
    maxAge: 15 * 60 * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...base,
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  const secure = env.COOKIE_SECURE || env.NODE_ENV === 'production';
  const base = {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };

  res.clearCookie(ACCESS_COOKIE_NAME, { ...base, path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...base, path: '/api/v1/auth' });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
    if (!token) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
      });
      return;
    }

    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
    }) as AccessJwtPayload;

    if (!decoded?.sub || decoded.type !== 'access') {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Invalid session.' },
      });
      return;
    }

    const user = await User.findOne({ _id: decoded.sub, isDeleted: false })
      .select('_id email role name')
      .lean();

    if (!user) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Account unavailable.' },
      });
      return;
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    };

    next();
  } catch {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Session expired or invalid.' },
    });
  }
}

export function requireRole(...roles: UserRole[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
      });
      return;
    }

    if (!roles.includes(req.user.role)) {
      await recordAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'RBAC_FORBIDDEN_ACCESS',
        resourceType: 'route',
        resourceId: req.originalUrl,
        status: 'failure',
        req,
      });
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Insufficient permissions.' },
      });
      return;
    }

    next();
  };
}
