import cookieParser from 'cookie-parser';
import express, { type Express, type Request, type Response } from 'express';
import { pinoHttp } from 'pino-http';
import { isDatabaseReady } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { isRedisReady } from './config/redis.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { rateLimit } from './middleware/rateLimit.js';
import {
  corsMiddleware,
  enforceHttpsInProduction,
  extraSecurityHeaders,
  helmetMiddleware,
  noSqlSanitizeGuard,
  requestTimeoutMiddleware,
} from './middleware/security.js';
import { accountRouter } from './routes/account.routes.js';
import { adminRouter } from './routes/admin.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { cartRouter } from './routes/cart.routes.js';
import { checkoutRouter } from './routes/checkout.routes.js';
import { orderRouter } from './routes/order.routes.js';
import { productRouter } from './routes/product.routes.js';
import { publicRouter } from './routes/public.routes.js';
import { uploadsRouter } from './routes/uploads.routes.js';
import { webhookRouter } from './routes/webhook.routes.js';
import { metricsMiddleware } from './services/metrics.service.js';

export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  app.use(requestTimeoutMiddleware(15000));
  app.use(metricsMiddleware);
  app.use(enforceHttpsInProduction);
  app.use(helmetMiddleware);
  app.use(extraSecurityHeaders);
  app.use(corsMiddleware);
  app.use(
    pinoHttp({
      logger,
      autoLogging: env.NODE_ENV !== 'test',
    }),
  );

  // Health & Readiness endpoints (stateless load balancer probes)
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'maison-lumiere-api',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/ready', async (_req: Request, res: Response) => {
    const dbReady = isDatabaseReady();
    const redisReady = await isRedisReady();
    const ok = dbReady && redisReady;
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ready' : 'degraded',
      checks: { database: dbReady, redis: redisReady },
      timestamp: new Date().toISOString(),
    });
  });

  app.use(
    rateLimit({
      keyPrefix: 'global',
      windowSeconds: 60,
      maxRequests: 240,
    }),
  );

  // Stripe webhook MUST receive raw unparsed request body for cryptographic signature verification
  app.use(
    '/api/v1/webhooks',
    express.raw({ type: 'application/json', limit: '256kb' }),
    webhookRouter,
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '50kb' }));
  app.use(cookieParser());
  app.use(noSqlSanitizeGuard);
  app.use(csrfProtection);

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/account', accountRouter);
  app.use('/api/v1/cart', cartRouter);
  app.use('/api/v1/checkout', checkoutRouter);
  app.use('/api/v1/orders', orderRouter);
  app.use('/api/v1/products', productRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/public', publicRouter);
  app.use('/api/v1/uploads', uploadsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
