import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { closeRedis } from '../src/config/redis.js';

describe('Health & Readiness Endpoints', () => {
  const app = createApp();

  it('GET /health returns 200 ok with security headers and hides X-Powered-By', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  it('GET /ready returns 503 when database is disconnected', async () => {
    const res = await request(app).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('degraded');
  });

  describe('when database and redis are connected', () => {
    beforeAll(async () => {
      await connectDatabase();
    });

    afterAll(async () => {
      await closeRedis();
      await disconnectDatabase();
    });

    it('GET /ready returns 200 ready', async () => {
      const res = await request(app).get('/ready');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ready');
      expect(res.body.checks.database).toBe(true);
      expect(res.body.checks.redis).toBe(true);
    });
  });
});
