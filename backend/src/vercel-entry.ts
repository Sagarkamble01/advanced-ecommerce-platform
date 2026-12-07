import express, { type NextFunction, type Request, type Response } from 'express';
import { createApp } from './app.js';
import {
  connectDatabase,
  isDatabaseReady,
  isMissingRemoteDbOnVercel,
} from './config/db.js';
import { logger } from './config/logger.js';
import { getRedis } from './config/redis.js';
import { ensureSeedData } from './scripts/seed.js';

const wrapper = express();
wrapper.disable('x-powered-by');

let seededOnce = false;
const coreApp = createApp();

wrapper.use(async (req: Request, res: Response, next: NextFunction) => {
  // Always allow health & readiness probes through cleanly
  if (req.path === '/health' || req.path === '/ready') {
    next();
    return;
  }

  if (isMissingRemoteDbOnVercel()) {
    res.status(503).json({
      error: {
        code: 'DATABASE_NOT_CONFIGURED',
        message:
          'Configure MONGODB_URI (MongoDB Atlas connection string) in Vercel Environment Variables to enable products, login, and orders.',
      },
    });
    return;
  }

  try {
    getRedis();
    if (!isDatabaseReady()) {
      await connectDatabase();
    }
    if (!seededOnce) {
      await ensureSeedData();
      seededOnce = true;
    }
    next();
  } catch (err) {
    logger.error({ err }, 'Serverless database initialization failed');
    res.status(503).json({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Database connection unavailable. Please verify MONGODB_URI and network access.',
      },
    });
  }
});

wrapper.use(coreApp);

export default wrapper;
