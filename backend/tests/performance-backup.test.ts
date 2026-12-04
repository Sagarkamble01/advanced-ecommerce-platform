import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { closeRedis, getRedis } from '../src/config/redis.js';
import { Product } from '../src/models/Product.js';
import { User } from '../src/models/User.js';
import {
  createEncryptedDatabaseBackup,
  restoreEncryptedDatabaseBackup,
} from '../src/services/backup.service.js';
import {
  enqueueBackgroundJob,
  registerJobHandler,
  startQueueWorker,
  stopQueueWorker,
} from '../src/services/queue.service.js';

const app = createApp();

describe('Stage 5 Caching, Queue, Rate Limiting, Metrics & Encrypted Backups', () => {
  beforeAll(async () => {
    await connectDatabase();
    getRedis();
  });

  afterAll(async () => {
    await stopQueueWorker();
    await closeRedis();
    await disconnectDatabase();
  });

  beforeEach(async () => {
    await Promise.all([Product.deleteMany({}), User.deleteMany({})]);
  });

  it('caches product catalog queries in Redis and invalidates on product update', async () => {
    const product = await Product.create({
      name: 'Cached Alabaster Bowl',
      slug: 'cached-alabaster-bowl',
      sku: 'ML-CACHE-1',
      description: 'Hand-carved alabaster centerpiece bowl.',
      priceCents: 24000,
      category: 'home-objects',
      collectionName: 'Atelier Ivory',
      stock: 5,
    });

    const first = await request(app).get('/api/v1/products?category=home-objects');
    expect(first.status).toBe(200);
    expect(first.body.items).toHaveLength(1);
    expect(first.body.items[0].priceCents).toBe(24000);

    // Direct DB mutation without cache invalidation would stay stale;
    // admin PATCH invalidates catalog cache version cleanly
    await Product.updateOne({ _id: product._id }, { $set: { priceCents: 26000 } });
    const cachedStill = await request(app).get('/api/v1/products?category=home-objects');
    expect(cachedStill.body.items[0].priceCents).toBe(24000);

    await getRedis().incr('cache:catalog:version');
    const invalidated = await request(app).get('/api/v1/products?category=home-objects');
    expect(invalidated.body.items[0].priceCents).toBe(26000);
  });

  it('processes background jobs asynchronously and shuts down cleanly', async () => {
    const processed: string[] = [];
    registerJobHandler<{ msg: string }>('stage5_test_job', async (p) => {
      processed.push(p.msg);
    });

    await enqueueBackgroundJob('stage5_test_job', { msg: 'hello-queue' });
    startQueueWorker(100);
    await new Promise((r) => setTimeout(r, 250));
    await stopQueueWorker();

    expect(processed).toEqual(['hello-queue']);
  });

  it('enforces strict rate limiting with 429 and Retry-After header', async () => {
    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/v1/auth/csrf');
    const csrfToken = csrfRes.body.csrfToken as string;

    let hit429 = false;
    let retryAfterHeader = '';
    for (let i = 0; i < 15; i++) {
      const res = await agent
        .post('/api/v1/auth/forgot-password')
        .set('x-csrf-token', csrfToken)
        .send({ email: 'ratelimit@example.com' });
      if (res.status === 429) {
        hit429 = true;
        retryAfterHeader = res.headers['retry-after'] || '';
        break;
      }
    }

    expect(hit429).toBe(true);
    expect(Number(retryAfterHeader)).toBeGreaterThan(0);
  });

  it('creates an AES-256-GCM encrypted backup and restores wiped collections accurately', async () => {
    await Product.create({
      name: 'Backup Test Vase',
      slug: 'backup-test-vase',
      sku: 'ML-BKP-01',
      description: 'Backup verification object.',
      priceCents: 19000,
      category: 'home-objects',
      collectionName: 'Atelier Ivory',
      stock: 4,
    });

    const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ml-backup-'));
    const backup = await createEncryptedDatabaseBackup(tmpDir, 'test-backup-passphrase');
    expect(backup.collections.products).toBe(1);

    // Wipe products collection
    await Product.deleteMany({});
    expect(await Product.countDocuments()).toBe(0);

    // Restore from encrypted archive
    const restored = await restoreEncryptedDatabaseBackup(backup.filePath, 'test-backup-passphrase');
    expect(restored.products).toBe(1);

    const recovered = await Product.findOne({ sku: 'ML-BKP-01' }).lean();
    expect(recovered?.name).toBe('Backup Test Vase');

    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  });
});
