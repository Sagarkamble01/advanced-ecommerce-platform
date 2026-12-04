import Stripe from 'stripe';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { closeRedis } from '../src/config/redis.js';
import { setStripeClientForTest } from '../src/config/stripe.js';
import { Cart } from '../src/models/Cart.js';
import { Order } from '../src/models/Order.js';
import { Product } from '../src/models/Product.js';
import { User } from '../src/models/User.js';
import { WebhookEvent } from '../src/models/WebhookEvent.js';
import { clearTestEmailOutbox, getTestEmailOutbox } from '../src/services/email.service.js';

const app = createApp();
const TEST_WEBHOOK_SECRET = 'whsec_test_maison_lumiere_secret_12345';

const realStripeHelper = new Stripe('sk_test_placeholder_for_hmac');

let piCounter = 0;
const mockCreatePaymentIntent = vi.fn(async (params: { amount: number }) => {
  piCounter += 1;
  return {
    id: `pi_test_${piCounter}`,
    client_secret: `pi_test_${piCounter}_secret_abc`,
    amount: params.amount,
  };
});

const mockRetrievePaymentIntent = vi.fn(async (id: string) => ({
  id,
  client_secret: `${id}_secret_abc`,
}));

const mockCancelPaymentIntent = vi.fn(async (id: string) => ({ id, status: 'canceled' }));
const mockRefundCreate = vi.fn(async () => ({ id: 're_test_1', status: 'succeeded' }));

const fakeStripeClient = {
  paymentIntents: {
    create: mockCreatePaymentIntent,
    retrieve: mockRetrievePaymentIntent,
    cancel: mockCancelPaymentIntent,
  },
  refunds: {
    create: mockRefundCreate,
  },
  webhooks: realStripeHelper.webhooks,
} as unknown as Stripe;

async function createVerifiedUserAgent(email: string, name: string) {
  const agent = request.agent(app);
  const csrfToken = (await agent.get('/api/v1/auth/csrf')).body.csrfToken as string;
  await agent.post('/api/v1/auth/register').set('x-csrf-token', csrfToken).send({
    email,
    name,
    password: 'LuxuryPassword123',
  });
  const outbox = getTestEmailOutbox();
  const latest = outbox[outbox.length - 1]!;
  const token = latest.text.match(/token=([a-f0-9]+)/i)![1]!;
  await agent
    .post('/api/v1/auth/verify-email')
    .set('x-csrf-token', csrfToken)
    .send({ token });
  await agent.post('/api/v1/auth/login').set('x-csrf-token', csrfToken).send({
    email,
    password: 'LuxuryPassword123',
  });
  return { agent, csrfToken };
}

describe('Stage 3 Stripe Payments, Server Pricing, Atomic Stock & Webhooks', () => {
  beforeAll(async () => {
    env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
    setStripeClientForTest(fakeStripeClient);
    await connectDatabase();
  });

  afterAll(async () => {
    setStripeClientForTest(null);
    await closeRedis();
    await disconnectDatabase();
  });

  beforeEach(async () => {
    clearTestEmailOutbox();
    mockCreatePaymentIntent.mockClear();
    mockRetrievePaymentIntent.mockClear();
    mockCancelPaymentIntent.mockClear();
    mockRefundCreate.mockClear();
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Cart.deleteMany({}),
      Order.deleteMany({}),
      WebhookEvent.deleteMany({}),
    ]);
  });

  it('calculates prices server-side, ignores client-tampered totals, and fulfills ONLY via verified webhook', async () => {
    const product = await Product.create({
      name: 'Silk Cashmere Throw',
      slug: 'silk-cashmere-throw',
      sku: 'ML-THROW-01',
      description: 'Hand-loomed ivory silk cashmere throw.',
      priceCents: 30000, // $300.00 -> free shipping (>= $250), 8.25% tax = 2475 -> total 32475
      category: 'home-objects',
      collectionName: 'Ivory Atelier',
      stock: 5,
    });

    const { agent, csrfToken } = await createVerifiedUserAgent('buyer@example.com', 'Buyer');
    await agent
      .put('/api/v1/cart/items')
      .set('x-csrf-token', csrfToken)
      .send({ productId: product._id.toString(), quantity: 1 });

    // Client tries to tamper priceCents / totalCents / discountCents -> must be ignored!
    const checkoutRes = await agent
      .post('/api/v1/checkout/payment-intent')
      .set('x-csrf-token', csrfToken)
      .set('idempotency-key', 'idem-key-1')
      .send({
        totalCents: 1,
        priceCents: 1,
        discountCents: 29999,
        shippingAddress: {
          recipientName: 'Buyer',
          line1: '742 Madison Ave',
          city: 'New York',
          state: 'NY',
          postalCode: '10065',
          country: 'US',
        },
      });

    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.totals.totalCents).toBe(32475);
    expect(mockCreatePaymentIntent).toHaveBeenCalledTimes(1);
    expect(mockCreatePaymentIntent.mock.calls[0]![0].amount).toBe(32475);

    const orderId = checkoutRes.body.orderId as string;

    // Order is still pending_payment before webhook (success redirect alone cannot fulfill)
    const beforeWebhook = await agent.get(`/api/v1/orders/${orderId}`);
    expect(beforeWebhook.status).toBe(200);
    expect(beforeWebhook.body.order.status).toBe('pending_payment');

    // Duplicate idempotency-key does NOT create a second order or second PaymentIntent
    const dupCheckout = await agent
      .post('/api/v1/checkout/payment-intent')
      .set('x-csrf-token', csrfToken)
      .set('idempotency-key', 'idem-key-1')
      .send({
        shippingAddress: {
          recipientName: 'Buyer',
          line1: '742 Madison Ave',
          city: 'New York',
          state: 'NY',
          postalCode: '10065',
          country: 'US',
        },
      });
    expect(dupCheckout.status).toBe(201);
    expect(dupCheckout.body.orderId).toBe(orderId);
    expect(mockCreatePaymentIntent).toHaveBeenCalledTimes(1);

    // Forged webhook signature -> rejected 400
    const payloadStr = JSON.stringify({
      id: 'evt_test_paid_1',
      object: 'event',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test_1', object: 'payment_intent' } },
    });

    const forged = await request(app)
      .post('/api/v1/webhooks/stripe')
      .set('stripe-signature', 't=123,v1=forgedsignature')
      .set('content-type', 'application/json')
      .send(payloadStr);
    expect(forged.status).toBe(400);

    // Valid Stripe cryptographic webhook signature -> fulfills order
    const validSig = realStripeHelper.webhooks.generateTestHeaderString({
      payload: payloadStr,
      secret: TEST_WEBHOOK_SECRET,
    });
    const wh1 = await request(app)
      .post('/api/v1/webhooks/stripe')
      .set('stripe-signature', validSig)
      .set('content-type', 'application/json')
      .send(payloadStr);
    expect(wh1.status).toBe(200);
    expect(wh1.body.received).toBe(true);

    const afterWebhook = await agent.get(`/api/v1/orders/${orderId}`);
    expect(afterWebhook.body.order.status).toBe('paid');

    // Replaying the same webhook event.id -> idempotent 200 duplicate
    const wh2 = await request(app)
      .post('/api/v1/webhooks/stripe')
      .set('stripe-signature', validSig)
      .set('content-type', 'application/json')
      .send(payloadStr);
    expect(wh2.status).toBe(200);
    expect(wh2.body.duplicate).toBe(true);
  });

  it('prevents overselling under concurrent checkouts and restores stock on failed payment webhook', async () => {
    const product = await Product.create({
      name: 'Limited Gold Carafe',
      slug: 'limited-gold-carafe',
      sku: 'ML-CARAFE-01',
      description: 'Single-edition champagne gold rim carafe.',
      priceCents: 20000,
      category: 'home-objects',
      collectionName: 'Limited',
      stock: 1,
    });

    const u1 = await createVerifiedUserAgent('first@example.com', 'First');
    const u2 = await createVerifiedUserAgent('second@example.com', 'Second');

    await u1.agent
      .put('/api/v1/cart/items')
      .set('x-csrf-token', u1.csrfToken)
      .send({ productId: product._id.toString(), quantity: 1 });
    await u2.agent
      .put('/api/v1/cart/items')
      .set('x-csrf-token', u2.csrfToken)
      .send({ productId: product._id.toString(), quantity: 1 });

    const addr = {
      recipientName: 'Collector',
      line1: '10 Place Vendome',
      city: 'New York',
      state: 'NY',
      postalCode: '10001',
      country: 'US',
    };

    const [r1, r2] = await Promise.all([
      u1.agent
        .post('/api/v1/checkout/payment-intent')
        .set('x-csrf-token', u1.csrfToken)
        .set('idempotency-key', 'race-1')
        .send({ shippingAddress: addr }),
      u2.agent
        .post('/api/v1/checkout/payment-intent')
        .set('x-csrf-token', u2.csrfToken)
        .set('idempotency-key', 'race-2')
        .send({ shippingAddress: addr }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winner = r1.status === 201 ? r1 : r2;
    const loserUser = r1.status === 201 ? u2 : u1;

    // Loser cannot inspect winner's order (IDOR check)
    const idorOrder = await loserUser.agent.get(`/api/v1/orders/${winner.body.orderId}`);
    expect(idorOrder.status).toBe(404);

    // Failed payment webhook cancels order and restores stock back to 1
    const orderDoc = await Order.findById(winner.body.orderId).lean();
    const failPayload = JSON.stringify({
      id: 'evt_test_fail_1',
      object: 'event',
      type: 'payment_intent.payment_failed',
      data: { object: { id: orderDoc!.stripePaymentIntentId, object: 'payment_intent' } },
    });
    const failSig = realStripeHelper.webhooks.generateTestHeaderString({
      payload: failPayload,
      secret: TEST_WEBHOOK_SECRET,
    });

    const failRes = await request(app)
      .post('/api/v1/webhooks/stripe')
      .set('stripe-signature', failSig)
      .set('content-type', 'application/json')
      .send(failPayload);
    expect(failRes.status).toBe(200);

    const refreshedProduct = await Product.findById(product._id).lean();
    expect(refreshedProduct?.stock).toBe(1);
  });
});
