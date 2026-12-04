import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { isTransactionSupported } from '../config/db.js';
import { env } from '../config/env.js';
import { emitSecurityAlert, logger } from '../config/logger.js';
import { getStripeClient } from '../config/stripe.js';
import { AppError } from '../middleware/errorHandler.js';
import { Cart } from '../models/Cart.js';
import { Order, type IOrder, type IShippingAddress } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { recordAudit } from './audit.service.js';
import { invalidateCatalogCache } from './cache.service.js';
import { enqueueEmail } from './email.service.js';
import {
  calculateOrderTotals,
  resolveItemPricing,
  type PricedCartItem,
} from './pricing.service.js';

export interface CheckoutInput {
  userId: string;
  userEmail: string;
  shippingAddress: IShippingAddress;
  promoCode?: string;
  idempotencyKey?: string;
}

export async function createCheckoutOrder(input: CheckoutInput): Promise<{
  order: IOrder;
  clientSecret: string | null;
}> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new AppError(
      503,
      'PAYMENTS_UNAVAILABLE',
      'Payment processor is not configured in this environment.',
    );
  }

  const normalizedIdempotencyKey = input.idempotencyKey
    ? `${input.userId}:${input.idempotencyKey}`
    : `${input.userId}:${crypto.randomUUID()}`;

  const existingOrder = await Order.findOne({ idempotencyKey: normalizedIdempotencyKey });
  if (existingOrder) {
    let existingSecret: string | null = null;
    if (existingOrder.stripePaymentIntentId) {
      const pi = await stripe.paymentIntents.retrieve(existingOrder.stripePaymentIntentId);
      existingSecret = pi.client_secret;
    }
    return { order: existingOrder, clientSecret: existingSecret };
  }

  const cart = await Cart.findOne({ userId: input.userId }).lean();
  if (!cart || cart.items.length === 0) {
    throw new AppError(400, 'EMPTY_CART', 'Your shopping bag is empty.');
  }

  const session = isTransactionSupported() ? await mongoose.startSession() : null;
  let createdOrder: IOrder | null = null;

  try {
    const runReservation = async (txnSession: mongoose.ClientSession | null) => {
      const productIds = cart.items.map((item) => item.productId);
      const products = await Product.find({ _id: { $in: productIds }, isActive: true }).session(
        txnSession,
      );
      const productMap = new Map(products.map((p) => [p._id.toString(), p]));

      const pricedItems: PricedCartItem[] = [];
      for (const item of cart.items) {
        const product = productMap.get(item.productId.toString());
        if (!product) {
          throw new AppError(400, 'PRODUCT_UNAVAILABLE', 'One or more items are no longer available.');
        }

        const resolved = resolveItemPricing(product, item.variantSku);
        const hasVariants = Boolean(item.variantSku && product.variants.length > 0);

        // Atomic conditional stock decrement to prevent overselling under concurrent checkouts
        const stockUpdate = hasVariants
          ? await Product.updateOne(
              {
                _id: product._id,
                isActive: true,
                variants: { $elemMatch: { sku: resolved.sku, stock: { $gte: item.quantity } } },
              },
              { $inc: { 'variants.$.stock': -item.quantity } },
              { session: txnSession ?? undefined },
            )
          : await Product.updateOne(
              { _id: product._id, isActive: true, stock: { $gte: item.quantity } },
              { $inc: { stock: -item.quantity } },
              { session: txnSession ?? undefined },
            );

        if (stockUpdate.modifiedCount === 0) {
          throw new AppError(
            409,
            'INSUFFICIENT_STOCK',
            `${product.name} does not have enough stock available.`,
          );
        }

        pricedItems.push({
          productId: product._id.toString(),
          name: product.name,
          slug: product.slug,
          sku: resolved.sku,
          variantName: resolved.variantName,
          unitPriceCents: resolved.unitPriceCents,
          quantity: item.quantity,
          lineTotalCents: resolved.unitPriceCents * item.quantity,
          availableStock: resolved.stock - item.quantity,
          imageUrl: product.images[0]?.url,
        });
      }

      const quote = calculateOrderTotals(pricedItems, input.promoCode ?? cart.promoCode);
      if (quote.totalCents <= 0) {
        throw new AppError(400, 'INVALID_ORDER_TOTAL', 'Order total must be greater than zero.');
      }

      const orderNumber = `ML-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;

      const [orderDoc] = await Order.create(
        [
          {
            orderNumber,
            userId: new mongoose.Types.ObjectId(input.userId),
            items: quote.items.map((i) => ({
              productId: new mongoose.Types.ObjectId(i.productId),
              name: i.name,
              slug: i.slug,
              sku: i.sku,
              variantName: i.variantName,
              unitPriceCents: i.unitPriceCents,
              quantity: i.quantity,
              imageUrl: i.imageUrl,
            })),
            subtotalCents: quote.subtotalCents,
            discountCents: quote.discountCents,
            shippingCents: quote.shippingCents,
            taxCents: quote.taxCents,
            totalCents: quote.totalCents,
            currency: 'usd',
            promoCode: quote.promoCode,
            status: 'pending_payment',
            shippingAddress: input.shippingAddress,
            idempotencyKey: normalizedIdempotencyKey,
            inventoryReleased: false,
          },
        ],
        { session: txnSession ?? undefined },
      );

      createdOrder = orderDoc!;
    };

    if (session) {
      await session.withTransaction(async () => {
        await runReservation(session);
      });
    } else {
      await runReservation(null);
    }

    if (!createdOrder) {
      throw new AppError(500, 'ORDER_CREATION_FAILED', 'Unable to initiate order.');
    }

    const order: IOrder = createdOrder;

    try {
      const paymentIntent = await stripe.paymentIntents.create(
        {
          amount: order.totalCents,
          currency: order.currency,
          automatic_payment_methods: { enabled: true },
          receipt_email: input.userEmail,
          metadata: {
            orderId: order._id.toString(),
            orderNumber: order.orderNumber,
            userId: input.userId,
          },
        },
        { idempotencyKey: `pi:${normalizedIdempotencyKey}` },
      );

      order.stripePaymentIntentId = paymentIntent.id;
      await order.save();
      await invalidateCatalogCache();

      return { order, clientSecret: paymentIntent.client_secret };
    } catch (stripeErr) {
      // Roll back reserved inventory if Stripe PaymentIntent creation fails
      await releaseOrderInventory(order._id.toString());
      await Order.updateOne({ _id: order._id }, { $set: { status: 'cancelled' } });
      logger.error({ err: stripeErr, orderId: order._id.toString() }, 'Stripe PaymentIntent failed');
      throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Unable to initialize payment.');
    }
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

export async function releaseOrderInventory(orderId: string): Promise<void> {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, inventoryReleased: false },
    { $set: { inventoryReleased: true } },
    { new: true },
  );
  if (!order) return;

  for (const item of order.items) {
    if (item.variantName) {
      await Product.updateOne(
        { _id: item.productId, 'variants.sku': item.sku },
        { $inc: { 'variants.$.stock': item.quantity } },
      );
    } else {
      await Product.updateOne({ _id: item.productId }, { $inc: { stock: item.quantity } });
    }
  }
  await invalidateCatalogCache();
}

export async function fulfillOrderFromWebhook(paymentIntentId: string): Promise<void> {
  const order = await Order.findOneAndUpdate(
    { stripePaymentIntentId: paymentIntentId, status: 'pending_payment' },
    { $set: { status: 'paid', paidAt: new Date() } },
    { new: true },
  );

  if (!order) return;

  await Cart.deleteOne({ userId: order.userId });

  const user = await User.findById(order.userId).select('email name').lean();
  if (user) {
    const orderUrl = `${env.APP_URL}/account/orders/${order._id.toString()}`;
    await enqueueEmail({
      to: user.email,
      subject: `Maison Lumière Order Confirmation ${order.orderNumber}`,
      text: `Thank you for your order ${order.orderNumber}. View your order details: ${orderUrl}`,
      html: `<p>Thank you for your order <strong>${order.orderNumber}</strong>.</p><p><a href="${orderUrl}">View your order</a></p>`,
    });
  }

  await recordAudit({
    actorId: order.userId,
    actorRole: 'system',
    action: 'ORDER_PAID_WEBHOOK',
    resourceType: 'order',
    resourceId: order._id.toString(),
    status: 'success',
    metadata: { totalCents: order.totalCents, orderNumber: order.orderNumber },
  });
}

export async function handlePaymentFailedFromWebhook(paymentIntentId: string): Promise<void> {
  const order = await Order.findOneAndUpdate(
    { stripePaymentIntentId: paymentIntentId, status: 'pending_payment' },
    { $set: { status: 'cancelled' } },
    { new: true },
  );
  if (!order) return;

  await releaseOrderInventory(order._id.toString());
  await recordAudit({
    actorId: order.userId,
    actorRole: 'system',
    action: 'ORDER_PAYMENT_FAILED',
    resourceType: 'order',
    resourceId: order._id.toString(),
    status: 'failure',
  });
}

export async function handleChargeRefundedFromWebhook(paymentIntentId: string): Promise<void> {
  const order = await Order.findOneAndUpdate(
    { stripePaymentIntentId: paymentIntentId, status: { $ne: 'refunded' } },
    { $set: { status: 'refunded', refundedAt: new Date() } },
    { new: true },
  );
  if (!order) return;

  await releaseOrderInventory(order._id.toString());
  await recordAudit({
    actorId: order.userId,
    actorRole: 'system',
    action: 'ORDER_REFUNDED_WEBHOOK',
    resourceType: 'order',
    resourceId: order._id.toString(),
    status: 'success',
  });
}

export async function handleChargeDisputeFromWebhook(paymentIntentId: string): Promise<void> {
  const order = await Order.findOneAndUpdate(
    { stripePaymentIntentId: paymentIntentId },
    { $set: { status: 'disputed' } },
    { new: true },
  );
  if (!order) return;

  void emitSecurityAlert('STRIPE_CHARGE_DISPUTE', {
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
  });

  await recordAudit({
    actorId: order.userId,
    actorRole: 'system',
    action: 'ORDER_DISPUTED_WEBHOOK',
    resourceType: 'order',
    resourceId: order._id.toString(),
    status: 'failure',
  });
}
