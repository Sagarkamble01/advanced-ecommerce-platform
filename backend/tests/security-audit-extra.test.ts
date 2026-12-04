import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { closeRedis } from '../src/config/redis.js';
import { User } from '../src/models/User.js';
import { clearTestEmailOutbox, getTestEmailOutbox } from '../src/services/email.service.js';

const app = createApp();

describe('Stage 6 Security Audit Regression Suite', () => {
  beforeAll(async () => {
    await connectDatabase();
  });

  afterAll(async () => {
    await closeRedis();
    await disconnectDatabase();
  });

  beforeEach(async () => {
    clearTestEmailOutbox();
    await User.deleteMany({});
  });

  it('enforces strict CORS allowlist and full security header posture', async () => {
    const allowed = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:3000');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(allowed.headers['permissions-policy']).toContain('camera=()');
    expect(allowed.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(allowed.headers['x-content-type-options']).toBe('nosniff');
    expect(allowed.headers['x-powered-by']).toBeUndefined();

    const blocked = await request(app)
      .get('/health')
      .set('Origin', 'https://attacker.example');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CORS_DENIED');
  });

  it('prevents privilege escalation via mass assignment on registration and profile update', async () => {
    const agent = request.agent(app);
    const csrfToken = (await agent.get('/api/v1/auth/csrf')).body.csrfToken as string;

    const reg = await agent
      .post('/api/v1/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({
        email: 'escalate@example.com',
        name: 'Normal Customer',
        password: 'LuxuryPassword123',
        role: 'admin', // Mass assignment attempt
      });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('customer');

    const token = getTestEmailOutbox()[0]!.text.match(/token=([a-f0-9]+)/i)![1]!;
    await agent
      .post('/api/v1/auth/verify-email')
      .set('x-csrf-token', csrfToken)
      .send({ token });
    await agent
      .post('/api/v1/auth/login')
      .set('x-csrf-token', csrfToken)
      .send({ email: 'escalate@example.com', password: 'LuxuryPassword123' });

    const patch = await agent
      .patch('/api/v1/account/profile')
      .set('x-csrf-token', csrfToken)
      .send({ name: 'Updated Customer', role: 'admin' });
    expect(patch.status).toBe(200);
    expect(patch.body.profile.role).toBe('customer');
  });

  it('blocks oversized JSON payloads (DoS protection) and path traversal on uploads', async () => {
    const oversized = 'A'.repeat(150 * 1024);
    const csrfRes = await request(app).get('/api/v1/auth/csrf');
    const csrfToken = csrfRes.body.csrfToken as string;
    const cookie = (csrfRes.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;

    const dosRes = await request(app)
      .post('/api/v1/public/newsletter')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({ email: `${oversized}@example.com` });
    expect(dosRes.status).toBe(413);

    const traversal = await request(app).get('/api/v1/uploads/..%2F..%2Fpackage.json');
    expect(traversal.status).toBe(400);
    expect(traversal.body.error.code).toBe('INVALID_FILENAME');
  });
});
