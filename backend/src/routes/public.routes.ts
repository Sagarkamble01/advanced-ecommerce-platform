import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { rateLimit } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { ContactMessage, NewsletterSubscriber } from '../models/PublicContent.js';
import { sanitizePlainText } from '../utils/sanitize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const publicRouter = Router();

const publicFormLimit = rateLimit({
  keyPrefix: 'public-form',
  windowSeconds: 15 * 60,
  maxRequests: 15,
});

const contactSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().max(254),
  subject: z.string().min(2).max(140),
  message: z.string().min(10).max(2000),
});

const newsletterSchema = z.object({
  email: z.string().email().max(254),
});

publicRouter.post(
  '/contact',
  publicFormLimit,
  validateBody(contactSchema),
  asyncHandler(async (req: Request, res: Response) => {
    await ContactMessage.create({
      name: sanitizePlainText(req.body.name),
      email: req.body.email.toLowerCase().trim(),
      subject: sanitizePlainText(req.body.subject),
      message: sanitizePlainText(req.body.message),
    });

    res.status(201).json({
      message: 'Thank you. Our client concierge will respond within one business day.',
    });
  }),
);

publicRouter.post(
  '/newsletter',
  publicFormLimit,
  validateBody(newsletterSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const email = req.body.email.toLowerCase().trim();
    await NewsletterSubscriber.updateOne(
      { email },
      { $setOnInsert: { email, subscribedAt: new Date() } },
      { upsert: true },
    );
    res.status(200).json({ message: 'You are subscribed to Maison Lumière dispatches.' });
  }),
);
