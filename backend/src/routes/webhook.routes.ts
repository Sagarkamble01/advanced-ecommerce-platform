import { Router, type Request, type Response } from 'express';
import type Stripe from 'stripe';
import { env } from '../config/env.js';
import { emitSecurityAlert, logger } from '../config/logger.js';
import { getWebhookVerifyClient } from '../config/stripe.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import {
  fulfillOrderFromWebhook,
  handleChargeDisputeFromWebhook,
  handleChargeRefundedFromWebhook,
  handlePaymentFailedFromWebhook,
} from '../services/order.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const webhookRouter = Router();

webhookRouter.post(
  '/stripe',
  asyncHandler(async (req: Request, res: Response) => {
    const signature = req.get('stripe-signature');
    if (!signature || !env.STRIPE_WEBHOOK_SECRET) {
      res.status(400).json({
        error: { code: 'WEBHOOK_SIGNATURE_MISSING', message: 'Missing webhook signature.' },
      });
      return;
    }

    if (!Buffer.isBuffer(req.body)) {
      res.status(400).json({
        error: { code: 'INVALID_RAW_BODY', message: 'Webhook requires raw request body.' },
      });
      return;
    }

    let event: Stripe.Event;
    try {
      const stripe = getWebhookVerifyClient();
      event = stripe.webhooks.constructEvent(req.body, signature, env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
      logger.warn({ err }, 'Stripe webhook signature verification failed');
      void emitSecurityAlert('STRIPE_WEBHOOK_SIGNATURE_INVALID', { ip: req.ip });
      res.status(400).json({
        error: { code: 'WEBHOOK_SIGNATURE_INVALID', message: 'Invalid webhook signature.' },
      });
      return;
    }

    // Idempotency: persist processed event.id via unique index
    try {
      await WebhookEvent.create({
        eventId: event.id,
        type: event.type,
        status: 'processing',
      });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        res.status(200).json({ received: true, duplicate: true });
        return;
      }
      throw err;
    }

    try {
      switch (event.type) {
        case 'payment_intent.succeeded': {
          const pi = event.data.object as Stripe.PaymentIntent;
          await fulfillOrderFromWebhook(pi.id);
          break;
        }
        case 'payment_intent.payment_failed':
        case 'payment_intent.canceled': {
          const pi = event.data.object as Stripe.PaymentIntent;
          await handlePaymentFailedFromWebhook(pi.id);
          break;
        }
        case 'charge.refunded': {
          const charge = event.data.object as Stripe.Charge;
          if (typeof charge.payment_intent === 'string') {
            await handleChargeRefundedFromWebhook(charge.payment_intent);
          }
          break;
        }
        case 'charge.dispute.created': {
          const dispute = event.data.object as Stripe.Dispute;
          if (typeof dispute.payment_intent === 'string') {
            await handleChargeDisputeFromWebhook(dispute.payment_intent);
          }
          break;
        }
        default: {
          await WebhookEvent.updateOne({ eventId: event.id }, { $set: { status: 'ignored' } });
          res.status(200).json({ received: true });
          return;
        }
      }

      await WebhookEvent.updateOne({ eventId: event.id }, { $set: { status: 'processed' } });
      res.status(200).json({ received: true });
    } catch (err) {
      await WebhookEvent.updateOne({ eventId: event.id }, { $set: { status: 'failed' } });
      throw err;
    }
  }),
);
