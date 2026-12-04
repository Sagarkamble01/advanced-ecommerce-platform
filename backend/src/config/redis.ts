import { Redis } from 'ioredis';
import RedisMock from 'ioredis-mock';
import { env } from './env.js';
import { logger } from './logger.js';

export type RedisLike = Redis;

let redisClient: RedisLike | null = null;

export function getRedis(): RedisLike {
  if (redisClient) return redisClient;

  if (env.USE_IN_MEMORY_DB || env.NODE_ENV === 'test') {
    redisClient = new RedisMock() as unknown as RedisLike;
    return redisClient;
  }

  redisClient = new Redis(env.REDIS_URL, {
    password: env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });

  redisClient.on('error', (err) => {
    logger.error({ err }, 'Redis client error');
  });

  return redisClient;
}

export async function isRedisReady(): Promise<boolean> {
  try {
    const pong = await getRedis().ping();
    return pong === 'PONG';
  } catch {
    return false;
  }
}

export async function closeRedis(): Promise<void> {
  if (!redisClient) return;
  try {
    await redisClient.quit();
  } catch {
    redisClient.disconnect();
  }
  redisClient = null;
}
