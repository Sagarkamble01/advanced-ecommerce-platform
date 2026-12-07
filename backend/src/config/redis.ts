import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

export interface RedisLike {
  ping(): Promise<string>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode?: string, ttlSeconds?: number): Promise<string>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
  ttl(key: string): Promise<number>;
  lpush(key: string, value: string): Promise<number>;
  rpop(key: string): Promise<string | null>;
  quit(): Promise<string>;
  disconnect(): void;
}

class InMemoryRedisFallback implements RedisLike {
  private readonly store = new Map<string, { value: string; expiresAt: number | null }>();
  private readonly lists = new Map<string, string[]>();

  private getEntry(key: string) {
    const item = this.store.get(key);
    if (!item) return null;
    if (item.expiresAt !== null && Date.now() >= item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return item;
  }

  async ping() {
    return 'PONG';
  }
  async get(key: string) {
    return this.getEntry(key)?.value ?? null;
  }
  async set(key: string, value: string, mode?: string, ttlSeconds?: number) {
    const expiresAt = mode === 'EX' && ttlSeconds ? Date.now() + ttlSeconds * 1000 : null;
    this.store.set(key, { value, expiresAt });
    return 'OK';
  }
  async incr(key: string) {
    const existing = this.getEntry(key);
    const next = (existing ? Number(existing.value) || 0 : 0) + 1;
    this.store.set(key, { value: String(next), expiresAt: existing?.expiresAt ?? null });
    return next;
  }
  async expire(key: string, seconds: number) {
    const existing = this.getEntry(key);
    if (!existing) return 0;
    existing.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }
  async ttl(key: string) {
    const existing = this.getEntry(key);
    if (!existing || existing.expiresAt === null) return -1;
    return Math.max(0, Math.ceil((existing.expiresAt - Date.now()) / 1000));
  }
  async lpush(key: string, value: string) {
    const arr = this.lists.get(key) ?? [];
    arr.unshift(value);
    this.lists.set(key, arr);
    return arr.length;
  }
  async rpop(key: string) {
    const arr = this.lists.get(key);
    return arr?.pop() ?? null;
  }
  async quit() {
    return 'OK';
  }
  disconnect() {
    this.store.clear();
    this.lists.clear();
  }
}

let redisClient: RedisLike | null = null;

export function getRedis(): RedisLike {
  if (redisClient) return redisClient;

  const isLocalRedisOnVercel =
    process.env.VERCEL === '1' &&
    (!process.env.REDIS_URL || env.REDIS_URL.includes('localhost'));

  if (env.USE_IN_MEMORY_DB || env.NODE_ENV === 'test' || isLocalRedisOnVercel) {
    redisClient = new InMemoryRedisFallback();
    return redisClient;
  }

  const client = new Redis(env.REDIS_URL, {
    password: env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
    ...(env.REDIS_URL.startsWith('rediss://') ? { tls: {} } : {}),
  });

  client.on('error', (err) => {
    logger.error({ err }, 'Redis client error');
  });

  redisClient = client as unknown as RedisLike;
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
