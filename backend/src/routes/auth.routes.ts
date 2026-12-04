import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { emitSecurityAlert } from '../config/logger.js';
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  requireAuth,
  setAuthCookies,
  signAccessToken,
} from '../middleware/auth.js';
import { createCsrfTokenPair, setCsrfCookie } from '../middleware/csrf.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { User } from '../models/User.js';
import { recordAudit } from '../services/audit.service.js';
import { enqueueEmail } from '../services/email.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../utils/crypto.js';
import { sanitizePlainText } from '../utils/sanitize.js';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email().max(254),
  name: z.string().min(2).max(80),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
});

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

const verifyEmailSchema = z.object({
  token: z.string().min(32).max(128),
});

const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
});

const resetPasswordSchema = z.object({
  token: z.string().min(32).max(128),
  password: registerSchema.shape.password,
});

const authRateLimit = rateLimit({
  keyPrefix: 'auth',
  windowSeconds: 15 * 60,
  maxRequests: 25,
});

const strictResetLimit = rateLimit({
  keyPrefix: 'auth-reset',
  windowSeconds: 15 * 60,
  maxRequests: 10,
});

authRouter.get('/csrf', (_req: Request, res: Response) => {
  const token = createCsrfTokenPair();
  setCsrfCookie(res, token);
  res.status(200).json({ csrfToken: token });
});

authRouter.post(
  '/register',
  authRateLimit,
  validateBody(registerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const email = req.body.email.toLowerCase().trim();
    const name = sanitizePlainText(req.body.name);

    const existing = await User.findOne({ email }).select('_id').lean();
    if (existing) {
      res.status(409).json({
        error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists.' },
      });
      return;
    }

    const passwordHash = await hashPassword(req.body.password);
    const rawVerifyToken = generateOpaqueToken(32);
    const emailVerifyTokenHash = hashToken(rawVerifyToken);
    const emailVerifyExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = await User.create({
      email,
      name,
      passwordHash,
      role: 'customer',
      emailVerified: false,
      emailVerifyTokenHash,
      emailVerifyExpiresAt,
    });

    const verifyUrl = `${env.APP_URL}/verify-email?token=${rawVerifyToken}`;
    await enqueueEmail({
      to: user.email,
      subject: 'Verify your Maison Lumière account',
      text: `Welcome to Maison Lumière. Verify your email here: ${verifyUrl}`,
      html: `<p>Welcome to <strong>Maison Lumière</strong>.</p><p>Please <a href="${verifyUrl}">verify your email address</a> within 24 hours.</p>`,
    });

    await recordAudit({
      actorId: user._id,
      actorRole: user.role,
      action: 'USER_REGISTERED',
      resourceType: 'user',
      resourceId: user._id.toString(),
      status: 'success',
      req,
    });

    res.status(201).json({
      message: 'Registration successful. Please check your email to verify your account.',
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
      },
    });
  }),
);

authRouter.post(
  '/verify-email',
  authRateLimit,
  validateBody(verifyEmailSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const tokenHash = hashToken(req.body.token);
    const user = await User.findOne({
      emailVerifyTokenHash: tokenHash,
      emailVerifyExpiresAt: { $gt: new Date() },
      isDeleted: false,
    }).select('+emailVerifyTokenHash +emailVerifyExpiresAt');

    if (!user) {
      res.status(400).json({
        error: { code: 'INVALID_TOKEN', message: 'Verification link is invalid or has expired.' },
      });
      return;
    }

    user.emailVerified = true;
    user.emailVerifyTokenHash = undefined;
    user.emailVerifyExpiresAt = undefined;
    await user.save();

    await recordAudit({
      actorId: user._id,
      actorRole: user.role,
      action: 'EMAIL_VERIFIED',
      resourceType: 'user',
      resourceId: user._id.toString(),
      status: 'success',
      req,
    });

    res.status(200).json({ message: 'Email verified successfully.' });
  }),
);

authRouter.post(
  '/login',
  authRateLimit,
  validateBody(loginSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const email = req.body.email.toLowerCase().trim();
    const user = await User.findOne({ email, isDeleted: false }).select('+passwordHash');

    if (!user) {
      await recordAudit({
        actorRole: 'anonymous',
        action: 'USER_LOGIN_FAILED',
        resourceType: 'user',
        status: 'failure',
        metadata: { reason: 'not_found' },
        req,
      });
      res.status(401).json({
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
      });
      return;
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      res.status(423).json({
        error: {
          code: 'ACCOUNT_LOCKED',
          message: 'Account temporarily locked due to repeated failed attempts. Try again later.',
        },
      });
      return;
    }

    const valid = await verifyPassword(user.passwordHash, req.body.password);
    if (!valid) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= 5) {
        const delayMs = Math.min(30 * 60 * 1000, 60 * 1000 * 2 ** (user.failedLoginAttempts - 5));
        user.lockUntil = new Date(Date.now() + delayMs);
        void emitSecurityAlert('BRUTE_FORCE_LOCKOUT', {
          userId: user._id.toString(),
          attempts: user.failedLoginAttempts,
          ip: req.ip,
        });
      }
      await user.save();
      await recordAudit({
        actorId: user._id,
        actorRole: user.role,
        action: 'USER_LOGIN_FAILED',
        resourceType: 'user',
        resourceId: user._id.toString(),
        status: 'failure',
        metadata: { attempts: user.failedLoginAttempts },
        req,
      });
      res.status(401).json({
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
      });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({
        error: {
          code: 'EMAIL_NOT_VERIFIED',
          message: 'Please verify your email address before signing in.',
        },
      });
      return;
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();

    const rawRefreshToken = generateOpaqueToken(40);
    const familyId = crypto.randomUUID();
    await RefreshSession.create({
      userId: user._id,
      familyId,
      tokenHash: hashToken(rawRefreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      ip: req.ip,
      userAgent: req.get('user-agent')?.slice(0, 256),
    });

    const accessToken = signAccessToken(user._id.toString(), user.role);
    setAuthCookies(res, accessToken, rawRefreshToken);

    await recordAudit({
      actorId: user._id,
      actorRole: user.role,
      action: 'USER_LOGIN',
      resourceType: 'session',
      resourceId: familyId,
      status: 'success',
      req,
    });

    res.status(200).json({
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
      },
    });
  }),
);

authRouter.post('/refresh', authRateLimit, asyncHandler(async (req: Request, res: Response) => {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!rawRefresh) {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Refresh session missing.' },
    });
    return;
  }

  const tokenHash = hashToken(rawRefresh);
  const existing = await RefreshSession.findOne({ tokenHash });

  if (!existing) {
    clearAuthCookies(res);
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Invalid refresh session.' },
    });
    return;
  }

  // Token replay detection: if a rotated token is reused, revoke the entire token family
  if (existing.revokedAt || existing.expiresAt.getTime() <= Date.now()) {
    await RefreshSession.updateMany(
      { familyId: existing.familyId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
    );
    clearAuthCookies(res);
    await recordAudit({
      actorId: existing.userId,
      action: 'REFRESH_TOKEN_REPLAY_DETECTED',
      resourceType: 'session',
      resourceId: existing.familyId,
      status: 'failure',
      req,
    });
    void emitSecurityAlert('TOKEN_REPLAY_DETECTED', {
      userId: existing.userId.toString(),
      familyId: existing.familyId,
      ip: req.ip,
    });
    res.status(401).json({
      error: { code: 'SESSION_REVOKED', message: 'Session invalidated for security.' },
    });
    return;
  }

  const user = await User.findOne({ _id: existing.userId, isDeleted: false })
    .select('_id email role name emailVerified')
    .lean();
  if (!user) {
    clearAuthCookies(res);
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Account unavailable.' },
    });
    return;
  }

  const nextRawRefresh = generateOpaqueToken(40);
  const nextHash = hashToken(nextRawRefresh);

  existing.revokedAt = new Date();
  existing.replacedByTokenHash = nextHash;
  await existing.save();

  await RefreshSession.create({
    userId: user._id,
    familyId: existing.familyId,
    tokenHash: nextHash,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    ip: req.ip,
    userAgent: req.get('user-agent')?.slice(0, 256),
  });

  const accessToken = signAccessToken(user._id.toString(), user.role);
  setAuthCookies(res, accessToken, nextRawRefresh);

  res.status(200).json({
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
    },
  });
}));

authRouter.post('/logout', asyncHandler(async (req: Request, res: Response) => {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (rawRefresh) {
    const session = await RefreshSession.findOne({ tokenHash: hashToken(rawRefresh) });
    if (session) {
      await RefreshSession.updateMany(
        { familyId: session.familyId, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
      );
      await recordAudit({
        actorId: session.userId,
        action: 'USER_LOGOUT',
        resourceType: 'session',
        resourceId: session.familyId,
        status: 'success',
        req,
      });
    }
  }
  clearAuthCookies(res);
  res.status(200).json({ message: 'Logged out successfully.' });
}));

authRouter.post(
  '/forgot-password',
  strictResetLimit,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const email = req.body.email.toLowerCase().trim();
    const user = await User.findOne({ email, isDeleted: false });

    if (user) {
      const rawResetToken = generateOpaqueToken(32);
      user.passwordResetTokenHash = hashToken(rawResetToken);
      user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await user.save();

      const resetUrl = `${env.APP_URL}/reset-password?token=${rawResetToken}`;
      await enqueueEmail({
        to: user.email,
        subject: 'Reset your Maison Lumière password',
        text: `Reset your password within 1 hour: ${resetUrl}`,
        html: `<p>Use this single-use link within 1 hour to <a href="${resetUrl}">reset your password</a>.</p>`,
      });

      await recordAudit({
        actorId: user._id,
        actorRole: user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        resourceType: 'user',
        resourceId: user._id.toString(),
        status: 'success',
        req,
      });
    }

    // Always return identical generic message to prevent account enumeration
    res.status(200).json({
      message: 'If an account with that email exists, password reset instructions have been sent.',
    });
  }),
);

authRouter.post(
  '/reset-password',
  strictResetLimit,
  validateBody(resetPasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const tokenHash = hashToken(req.body.token);
    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isDeleted: false,
    }).select('+passwordResetTokenHash +passwordResetExpiresAt');

    if (!user) {
      res.status(400).json({
        error: { code: 'INVALID_TOKEN', message: 'Reset token is invalid or has expired.' },
      });
      return;
    }

    user.passwordHash = await hashPassword(req.body.password);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();

    await RefreshSession.updateMany(
      { userId: user._id, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
    );

    await recordAudit({
      actorId: user._id,
      actorRole: user.role,
      action: 'PASSWORD_RESET_COMPLETED',
      resourceType: 'user',
      resourceId: user._id.toString(),
      status: 'success',
      req,
    });

    clearAuthCookies(res);
    res.status(200).json({ message: 'Password has been reset successfully.' });
  }),
);

authRouter.get('/me', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findOne({ _id: req.user!.id, isDeleted: false })
    .select('_id email name role emailVerified createdAt')
    .lean();
  if (!user) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
    return;
  }
  res.status(200).json({
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
    },
  });
}));
