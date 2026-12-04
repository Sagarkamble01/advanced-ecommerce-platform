import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { getStripeClient } from '../config/stripe.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { Order } from '../models/Order.js';
import { createCheckoutOrder, releaseOrderInventory } from '../services/order.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sanitizePlainText } from '../utils/sanitize.js';

export const checkoutRouter = Router();
checkoutRouter.use(requireAuth);

const checkoutRateLimit = rateLimit({
  keyPrefix: 'checkout',
  windowSeconds: 60,
  maxRequests: 20,
});

const createPaymentIntentSchema = z.object({
  promoCode: z.string().trim().max(32).optional(),
  shippingAddress: z.object({
    recipientName: z.string().min(2).max(80),
    line1: z.string().min(3).max(140),
    line2: z.string().max(140).optional(),
    city: z.string().min(2).max(80),
    state: z.string().min(2).max(80),
    postalCode: z.string().min(3).max(24),
    country: z.string().length(2),
  }),
});

checkoutRouter.post(
  '/payment-intent',
  checkoutRateLimit,
  validateBody(createPaymentIntentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const addr = req.body.shippingAddress;
    const idempotencyKey = req.get('idempotency-key')?.slice(0, 128);

    const { order, clientSecret } = await createCheckoutOrder({
      userId: req.user!.id,
      userEmail: req.user!.email,
      promoCode: req.body.promoCode,
      idempotencyKey,
      shippingAddress: {
        recipientName: sanitizePlainText(addr.recipientName),
        line1: sanitizePlainText(addr.line1),
        line2: addr.line2 ? sanitizePlainText(addr.line2) : undefined,
        city: sanitizePlainText(addr.city),
        state: sanitizePlainText(addr.state),
        postalCode: sanitizePlainText(addr.postalCode),
        country: addr.country.toUpperCase(),
      },
    });

    res.status(201).json({
      orderId: order._id.toString(),
      orderNumber: order.orderNumber,
      clientSecret,
      totals: {
        subtotalCents: order.subtotalCents,
        discountCents: order.discountCents,
        shippingCents: order.shippingCents,
        taxCents: order.taxCents,
        totalCents: order.totalCents,
        currency: order.currency,
      },
    });
  }),
);

checkoutRouter.post(
  '/cancel/:orderId',
  checkoutRateLimit,
  asyncHandler(async (req: Request, res: Response) => {
    const orderId = String(req.params.orderId || '');
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid order ID.' } });
      return;
    }

    const order = await Order.findOneAndUpdate(
      { _id: orderId, userId: req.user!.id, status: 'pending_payment' },
      { $set: { status: 'cancelled' } },
      { new: true },
    );

    if (!order) {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Pending order not found.' },
      });
      return;
    }

    await releaseOrderInventory(order._id.toString());

    const stripe = getStripeClient();
    if (stripe && order.stripePaymentIntentId) {
      try {
        await stripe.paymentIntents.cancel(order.stripePaymentIntentId);
      } catch {
        // Ignore if already cancelled or finalized
      }
    }

    res.status(200).json({ message: 'Order cancelled and reserved stock released.' });
  }),
);
