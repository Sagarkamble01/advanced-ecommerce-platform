import Stripe from 'stripe';
import { env } from './env.js';

let stripeInstance: Stripe | null = null;
let overrideStripeInstance: Stripe | null = null;

export function setStripeClientForTest(client: Stripe | null): void {
  overrideStripeInstance = client;
}

export function getStripeClient(): Stripe | null {
  if (overrideStripeInstance) return overrideStripeInstance;
  if (stripeInstance) return stripeInstance;
  if (!env.STRIPE_SECRET_KEY || env.STRIPE_SECRET_KEY.includes('replace-with')) {
    return null;
  }
  stripeInstance = new Stripe(env.STRIPE_SECRET_KEY);
  return stripeInstance;
}

export function getWebhookVerifyClient(): Stripe {
  if (overrideStripeInstance) return overrideStripeInstance;
  // Stripe.webhooks.constructEvent only uses HMAC-SHA256 with the webhook secret
  return getStripeClient() ?? new Stripe('sk_test_webhook_verify_placeholder');
}
