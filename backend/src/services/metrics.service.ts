import mongoose from 'mongoose';
import type { NextFunction, Request, Response } from 'express';
import { emitSecurityAlert } from '../config/logger.js';
import { getRedis } from '../config/redis.js';

const latenciesMs: number[] = [];
const MAX_SAMPLES = 1000;
let totalRequests = 0;
let error5xxCount = 0;
let rateLimited429Count = 0;

export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    totalRequests += 1;
    if (latenciesMs.length >= MAX_SAMPLES) {
      latenciesMs.shift();
    }
    latenciesMs.push(durationMs);

    if (res.statusCode >= 500) {
      error5xxCount += 1;
      if (error5xxCount % 10 === 0) {
        void emitSecurityAlert('HIGH_5XX_ERROR_RATE', {
          path: req.originalUrl,
          error5xxCount,
        });
      }
    } else if (res.statusCode === 429) {
      rateLimited429Count += 1;
    }
  });
  next();
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

export async function getSystemMetricsSnapshot() {
  const sorted = [...latenciesMs].sort((a, b) => a - b);
  const mem = process.memoryUsage();

  let redisLatencyMs = -1;
  try {
    const t0 = process.hrtime.bigint();
    await getRedis().ping();
    redisLatencyMs = Math.round((Number(process.hrtime.bigint() - t0) / 1e6) * 100) / 100;
  } catch {
    redisLatencyMs = -1;
  }

  return {
    uptimeSeconds: Math.round(process.uptime()),
    requests: {
      total: totalRequests,
      error5xx: error5xxCount,
      rateLimited429: rateLimited429Count,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      p99Ms: percentile(sorted, 99),
    },
    memoryMb: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
    },
    database: {
      readyState: mongoose.connection.readyState,
    },
    redis: {
      pingMs: redisLatencyMs,
    },
  };
}
