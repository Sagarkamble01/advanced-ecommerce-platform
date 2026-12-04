import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { closeRedis } from '../src/config/redis.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Product } from '../src/models/Product.js';
import { User } from '../src/models/User.js';
import { clearTestEmailOutbox, getTestEmailOutbox } from '../src/services/email.service.js';

const app = createApp();

async function getCsrfAgent() {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/v1/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken as string;
  return { agent, csrfToken };
}

function extractTokenFromEmail(emailText: string): string {
  const match = emailText.match(/token=([a-f0-9]+)/i);
  if (!match?.[1]) throw new Error('Token not found in email');
  return match[1];
}

describe('Stage 2 Security, Auth, RBAC, IDOR & Input Validation', () => {
  beforeAll(async () => {
    await connectDatabase();
  });

  afterAll(async () => {
    await closeRedis();
    await disconnectDatabase();
  });

  beforeEach(async () => {
    clearTestEmailOutbox();
    await Promise.all([User.deleteMany({}), Product.deleteMany({}), AuditLog.deleteMany({})]);
  });

  it('rejects state-changing requests without CSRF token', async () => {
    const res = await request(app).post('/api/v1/public/newsletter').send({ email: 'a@b.com' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('blocks NoSQL injection operator keys in body and query', async () => {
    const { agent, csrfToken } = await getCsrfAgent();
    const resBody = await agent
      .post('/api/v1/auth/login')
      .set('x-csrf-token', csrfToken)
      .send({ email: { $ne: '' }, password: 'Password123!' });
    expect(resBody.status).toBe(400);
    expect(resBody.body.error.code).toBe('INVALID_INPUT');

    const resQuery = await agent.get('/api/v1/products?category[$gt]=');
    expect(resQuery.status).toBe(400);
  });

  it('hashes password with Argon2id, enforces email verification, and detects refresh token replay', async () => {
    const { agent, csrfToken } = await getCsrfAgent();

    const reg = await agent
      .post('/api/v1/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({
        email: 'claire@example.com',
        name: 'Claire Dubois',
        password: 'LuxuryPassword123',
      });
    expect(reg.status).toBe(201);

    const dbUser = await User.findOne({ email: 'claire@example.com' }).select('+passwordHash');
    expect(dbUser?.passwordHash.startsWith('$argon2id$')).toBe(true);

    // Login before verify -> 403
    const earlyLogin = await agent
      .post('/api/v1/auth/login')
      .set('x-csrf-token', csrfToken)
      .send({ email: 'claire@example.com', password: 'LuxuryPassword123' });
    expect(earlyLogin.status).toBe(403);

    // Verify email from outbox
    const outbox = getTestEmailOutbox();
    const verifyToken = extractTokenFromEmail(outbox[0]!.text);
    const verifyRes = await agent
      .post('/api/v1/auth/verify-email')
      .set('x-csrf-token', csrfToken)
      .send({ token: verifyToken });
    expect(verifyRes.status).toBe(200);

    // Login succeeds and sets HttpOnly cookies
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .set('x-csrf-token', csrfToken)
      .send({ email: 'claire@example.com', password: 'LuxuryPassword123' });
    expect(loginRes.status).toBe(200);
    const setCookies = loginRes.headers['set-cookie'] as unknown as string[];
    const oldRefreshCookie = setCookies.find((c) => c.startsWith('ml_refresh='));
    expect(oldRefreshCookie).toContain('HttpOnly');

    // Rotate refresh token once
    const refresh1 = await agent.post('/api/v1/auth/refresh').set('x-csrf-token', csrfToken);
    expect(refresh1.status).toBe(200);

    // Replay old refresh token -> triggers family revocation
    const replayAgent = request.agent(app);
    const csrf2 = (await replayAgent.get('/api/v1/auth/csrf')).body.csrfToken as string;
    const replayRes = await replayAgent
      .post('/api/v1/auth/refresh')
      .set('x-csrf-token', csrf2)
      .set('Cookie', [`ml_csrf=${csrf2}`, oldRefreshCookie!.split(';')[0]!].join('; '));
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('SESSION_REVOKED');
  });

  it('enforces brute-force lockout and anti-enumeration on forgot-password', async () => {
    const { agent, csrfToken } = await getCsrfAgent();
    await agent
      .post('/api/v1/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({ email: 'lock@example.com', name: 'Lock User', password: 'LuxuryPassword123' });

    for (let i = 0; i < 5; i++) {
      const fail = await agent
        .post('/api/v1/auth/login')
        .set('x-csrf-token', csrfToken)
        .send({ email: 'lock@example.com', password: 'WrongPassword123' });
      expect(fail.status).toBe(401);
    }

    const locked = await agent
      .post('/api/v1/auth/login')
      .set('x-csrf-token', csrfToken)
      .send({ email: 'lock@example.com', password: 'WrongPassword123' });
    expect(locked.status).toBe(423);

    // Anti-enumeration: identical 200 for existing and non-existing email
    const f1 = await agent
      .post('/api/v1/auth/forgot-password')
      .set('x-csrf-token', csrfToken)
      .send({ email: 'lock@example.com' });
    const f2 = await agent
      .post('/api/v1/auth/forgot-password')
      .set('x-csrf-token', csrfToken)
      .send({ email: 'nobody@example.com' });
    expect(f1.status).toBe(200);
    expect(f2.status).toBe(200);
    expect(f1.body.message).toBe(f2.body.message);
  });

  it('prevents IDOR across user addresses and blocks customer access to admin APIs', async () => {
    const u1 = await getCsrfAgent();
    await u1.agent.post('/api/v1/auth/register').set('x-csrf-token', u1.csrfToken).send({
      email: 'alice@example.com',
      name: 'Alice',
      password: 'LuxuryPassword123',
    });
    const t1 = extractTokenFromEmail(getTestEmailOutbox()[0]!.text);
    await u1.agent
      .post('/api/v1/auth/verify-email')
      .set('x-csrf-token', u1.csrfToken)
      .send({ token: t1 });
    await u1.agent.post('/api/v1/auth/login').set('x-csrf-token', u1.csrfToken).send({
      email: 'alice@example.com',
      password: 'LuxuryPassword123',
    });

    const addrRes = await u1.agent
      .post('/api/v1/account/addresses')
      .set('x-csrf-token', u1.csrfToken)
      .send({
        label: 'Home',
        recipientName: 'Alice',
        line1: '100 Fifth Ave',
        city: 'New York',
        state: 'NY',
        postalCode: '10011',
        country: 'US',
        phone: '+12125550101',
      });
    expect(addrRes.status).toBe(201);
    const aliceAddrId = addrRes.body.address.id as string;

    const u2 = await getCsrfAgent();
    await u2.agent.post('/api/v1/auth/register').set('x-csrf-token', u2.csrfToken).send({
      email: 'bob@example.com',
      name: 'Bob',
      password: 'LuxuryPassword123',
    });
    const t2 = extractTokenFromEmail(getTestEmailOutbox()[1]!.text);
    await u2.agent
      .post('/api/v1/auth/verify-email')
      .set('x-csrf-token', u2.csrfToken)
      .send({ token: t2 });
    await u2.agent.post('/api/v1/auth/login').set('x-csrf-token', u2.csrfToken).send({
      email: 'bob@example.com',
      password: 'LuxuryPassword123',
    });

    // Bob tries to delete Alice's address -> 404 (strictly scoped to Bob's userId)
    const idorAttempt = await u2.agent
      .delete(`/api/v1/account/addresses/${aliceAddrId}`)
      .set('x-csrf-token', u2.csrfToken);
    expect(idorAttempt.status).toBe(404);

    // Bob tries to access admin analytics -> 403
    const adminAttempt = await u2.agent.get('/api/v1/admin/analytics');
    expect(adminAttempt.status).toBe(403);
  });

  it('sanitizes XSS payloads in reviews and rejects spoofed image uploads', async () => {
    const adminSession = await getCsrfAgent();
    await adminSession.agent
      .post('/api/v1/auth/register')
      .set('x-csrf-token', adminSession.csrfToken)
      .send({
        email: 'admin@example.com',
        name: 'Admin',
        password: 'LuxuryPassword123',
      });
    const verifyTok = extractTokenFromEmail(getTestEmailOutbox()[0]!.text);
    await adminSession.agent
      .post('/api/v1/auth/verify-email')
      .set('x-csrf-token', adminSession.csrfToken)
      .send({ token: verifyTok });
    await User.updateOne({ email: 'admin@example.com' }, { $set: { role: 'admin' } });
    await adminSession.agent
      .post('/api/v1/auth/login')
      .set('x-csrf-token', adminSession.csrfToken)
      .send({ email: 'admin@example.com', password: 'LuxuryPassword123' });

    const prod = await adminSession.agent
      .post('/api/v1/products')
      .set('x-csrf-token', adminSession.csrfToken)
      .send({
        name: 'Alabaster Sculpted Vessel',
        slug: 'alabaster-sculpted-vessel',
        sku: 'ML-VESSEL-01',
        description: 'Hand-carved Volterra alabaster decorative vessel.',
        priceCents: 38000,
        category: 'home-objects',
        collectionName: 'Atelier Lumière',
        stock: 10,
      });
    expect(prod.status).toBe(201);
    const productId = prod.body.product._id as string;

    // Review with XSS payload -> sanitized
    const reviewRes = await adminSession.agent
      .post(`/api/v1/products/${productId}/reviews`)
      .set('x-csrf-token', adminSession.csrfToken)
      .send({
        rating: 5,
        title: '<b>Exquisite</b><script>alert(1)</script>',
        comment: 'Stunning craftsmanship.<img src=x onerror=alert(1)>',
      });
    expect(reviewRes.status).toBe(201);
    expect(reviewRes.body.review.title).not.toContain('<script>');
    expect(reviewRes.body.review.comment).not.toContain('onerror');

    // Spoofed PNG upload (bad magic bytes) -> rejected
    const fakeUpload = await adminSession.agent
      .post('/api/v1/products/upload-image')
      .set('x-csrf-token', adminSession.csrfToken)
      .attach('image', Buffer.from('not-a-real-png-payload'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(fakeUpload.status).toBe(400);

    // Valid PNG magic bytes -> accepted & safely served
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const realUpload = await adminSession.agent
      .post('/api/v1/products/upload-image')
      .set('x-csrf-token', adminSession.csrfToken)
      .attach('image', validPng, { filename: 'vessel.png', contentType: 'image/png' });
    expect(realUpload.status).toBe(201);
    expect(realUpload.body.url).toMatch(/^\/api\/v1\/uploads\/[0-9a-f-]+\.png$/);
  });
});
