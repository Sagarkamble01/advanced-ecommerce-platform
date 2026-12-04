import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closeRedis, getRedis } from './config/redis.js';
import { ensureSeedData } from './scripts/seed.js';
import { startQueueWorker, stopQueueWorker } from './services/queue.service.js';

async function bootstrap(): Promise<void> {
  await connectDatabase();
  getRedis();
  if (env.USE_IN_MEMORY_DB) {
    await ensureSeedData();
  }
  startQueueWorker();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Maison Lumiere API listening');
  });

  let shuttingDown = false;
  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');
    server.close(async () => {
      await stopQueueWorker();
      await closeRedis();
      await disconnectDatabase();
      logger.info('Shutdown complete');
      process.exit(0);
    });
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000).unref();
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void bootstrap();
