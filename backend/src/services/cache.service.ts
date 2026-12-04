import { getRedis } from '../config/redis.js';
import { logger } from '../config/logger.js';

const CATALOG_VERSION_KEY = 'cache:catalog:version';

export async function getCatalogCacheVersion(): Promise<string> {
  try {
    const redis = getRedis();
    const version = await redis.get(CATALOG_VERSION_KEY);
    if (version) return version;
    await redis.set(CATALOG_VERSION_KEY, '1');
    return '1';
  } catch {
    return '1';
  }
}

export async function invalidateCatalogCache(): Promise<void> {
  try {
    await getRedis().incr(CATALOG_VERSION_KEY);
  } catch (err) {
    logger.warn({ err }, 'Catalog cache version increment failed');
  }
}

export async function getCachedOrFetch<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
): Promise<{ data: T; cacheHit: boolean }> {
  try {
    const redis = getRedis();
    const cached = await redis.get(key);
    if (cached) {
      return { data: JSON.parse(cached) as T, cacheHit: true };
    }
    const fresh = await fetcher();
    await redis.set(key, JSON.stringify(fresh), 'EX', ttlSeconds);
    return { data: fresh, cacheHit: false };
  } catch {
    const fresh = await fetcher();
    return { data: fresh, cacheHit: false };
  }
}
