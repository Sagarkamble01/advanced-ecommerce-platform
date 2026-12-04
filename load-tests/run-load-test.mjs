import http from 'node:http';

process.env.NODE_ENV = 'production';
process.env.USE_IN_MEMORY_DB = 'true';
process.env.TRUST_PROXY = 'true';
process.env.LOG_LEVEL = 'silent';

const { createApp } = await import('../backend/dist/app.js');
const { connectDatabase, disconnectDatabase } = await import('../backend/dist/config/db.js');
const { closeRedis, getRedis } = await import('../backend/dist/config/redis.js');
const { ensureSeedData } = await import('../backend/dist/scripts/seed.js');

async function runScenario(baseUrl, path, { concurrency, durationMs, headers = {} }) {
  const latencies = [];
  let okCount = 0;
  let rateLimitedCount = 0;
  let errCount = 0;
  const endTime = Date.now() + durationMs;

  async function worker() {
    while (Date.now() < endTime) {
      const t0 = process.hrtime.bigint();
      try {
        const res = await fetch(`${baseUrl}${path}`, { headers });
        const dt = Number(process.hrtime.bigint() - t0) / 1e6;
        latencies.push(dt);
        if (res.status === 200) okCount += 1;
        else if (res.status === 429) rateLimitedCount += 1;
        else errCount += 1;
        await res.arrayBuffer();
      } catch {
        errCount += 1;
      }
    }
  }

  const start = Date.now();
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const elapsedSec = (Date.now() - start) / 1000;
  latencies.sort((a, b) => a - b);

  const pct = (p) => {
    if (latencies.length === 0) return 0;
    const idx = Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length));
    return Math.round(latencies[idx] * 100) / 100;
  };

  const total = okCount + rateLimitedCount + errCount;
  return {
    path,
    concurrency,
    elapsedSec: Math.round(elapsedSec * 100) / 100,
    totalRequests: total,
    rps: Math.round((total / elapsedSec) * 10) / 10,
    okCount,
    rateLimitedCount,
    errCount,
    p50Ms: pct(50),
    p95Ms: pct(95),
    p99Ms: pct(99),
  };
}

async function main() {
  await connectDatabase();
  getRedis();
  await ensureSeedData();

  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // Warm cache
  await fetch(`${baseUrl}/api/v1/products?limit=12`);
  await fetch(`${baseUrl}/api/v1/products/volterra-alabaster-vessel`);

  // Spread across simulated client IPs to measure raw endpoint throughput without tripping per-IP 240/min limit
  let ipCounter = 1;
  async function runDistributedScenario(path, opts) {
    const latencies = [];
    let okCount = 0;
    let rateLimitedCount = 0;
    let errCount = 0;
    const endTime = Date.now() + opts.durationMs;

    async function worker(workerId) {
      while (Date.now() < endTime) {
        const ip = `10.0.${Math.floor((ipCounter + workerId) / 250) % 250}.${((ipCounter + workerId) % 250) + 1}`;
        ipCounter += 1;
        const t0 = process.hrtime.bigint();
        try {
          const res = await fetch(`${baseUrl}${path}`, {
            headers: { 'x-forwarded-for': ip, 'x-forwarded-proto': 'https' },
          });
          const dt = Number(process.hrtime.bigint() - t0) / 1e6;
          latencies.push(dt);
          if (res.status === 200) okCount += 1;
          else if (res.status === 429) rateLimitedCount += 1;
          else errCount += 1;
          await res.arrayBuffer();
        } catch {
          errCount += 1;
        }
      }
    }

    const start = Date.now();
    await Promise.all(Array.from({ length: opts.concurrency }, (_, i) => worker(i)));
    const elapsedSec = (Date.now() - start) / 1000;
    latencies.sort((a, b) => a - b);
    const pct = (p) => {
      if (latencies.length === 0) return 0;
      const idx = Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length));
      return Math.round(latencies[idx] * 100) / 100;
    };
    const total = okCount + rateLimitedCount + errCount;
    return {
      path,
      concurrency: opts.concurrency,
      elapsedSec: Math.round(elapsedSec * 100) / 100,
      totalRequests: total,
      rps: Math.round((total / elapsedSec) * 10) / 10,
      okCount,
      rateLimitedCount,
      errCount,
      p50Ms: pct(50),
      p95Ms: pct(95),
      p99Ms: pct(99),
    };
  }

  const catalogResult = await runDistributedScenario('/api/v1/products?limit=12', {
    concurrency: 30,
    durationMs: 3000,
  });

  const detailResult = await runDistributedScenario(
    '/api/v1/products/volterra-alabaster-vessel',
    {
      concurrency: 30,
      durationMs: 3000,
    },
  );

  // Single-IP burst verifying 429 rate-limit protection
  const rateLimitResult = await runScenario(baseUrl, '/api/v1/products?limit=4', {
    concurrency: 20,
    durationMs: 1500,
    headers: { 'x-forwarded-for': '203.0.113.55', 'x-forwarded-proto': 'https' },
  });

  const mem = process.memoryUsage();
  console.log(
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        nodeVersion: process.version,
        scenarios: [catalogResult, detailResult, rateLimitResult],
        processMemoryMb: {
          rss: Math.round(mem.rss / 1024 / 1024),
          heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
        },
      },
      null,
      2,
    ),
  );

  await new Promise((resolve) => server.close(resolve));
  await closeRedis();
  await disconnectDatabase();
}

void main();
