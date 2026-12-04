import { logger } from '../config/logger.js';
import { getRedis } from '../config/redis.js';

export type JobHandler<T = unknown> = (payload: T) => Promise<void>;

interface QueuedJob {
  id: string;
  type: string;
  payload: unknown;
  attempts: number;
}

const QUEUE_KEY = 'jobs:default';
const handlers = new Map<string, JobHandler>();
let workerTimer: NodeJS.Timeout | null = null;
let processing = false;

export function registerJobHandler<T>(type: string, handler: JobHandler<T>): void {
  handlers.set(type, handler as JobHandler);
}

export async function enqueueBackgroundJob(type: string, payload: unknown): Promise<void> {
  const job: QueuedJob = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    payload,
    attempts: 0,
  };
  await getRedis().lpush(QUEUE_KEY, JSON.stringify(job));
}

async function processNextBatch(): Promise<void> {
  if (processing) return;
  processing = true;
  try {
    const redis = getRedis();
    for (let i = 0; i < 10; i++) {
      const raw = await redis.rpop(QUEUE_KEY);
      if (!raw) break;
      const job = JSON.parse(raw) as QueuedJob;
      const handler = handlers.get(job.type);
      if (!handler) continue;
      try {
        await handler(job.payload);
      } catch (err) {
        job.attempts += 1;
        logger.error({ err, jobType: job.type, attempts: job.attempts }, 'Background job failed');
        if (job.attempts < 3) {
          await redis.lpush(QUEUE_KEY, JSON.stringify(job));
        }
      }
    }
  } finally {
    processing = false;
  }
}

export function startQueueWorker(intervalMs = 1500): void {
  if (workerTimer) return;
  workerTimer = setInterval(() => {
    void processNextBatch();
  }, intervalMs);
  workerTimer.unref();
}

export async function stopQueueWorker(): Promise<void> {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
  await processNextBatch();
}
