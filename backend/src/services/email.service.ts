import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { enqueueBackgroundJob, registerJobHandler } from './queue.service.js';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  queuedAt: string;
}

const testOutbox: OutboundEmail[] = [];

export function getTestEmailOutbox(): OutboundEmail[] {
  return testOutbox;
}

export function clearTestEmailOutbox(): void {
  testOutbox.length = 0;
}

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!env.SMTP_HOST || env.NODE_ENV === 'test') return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

export async function deliverEmail(payload: OutboundEmail): Promise<void> {
  const mailer = getTransporter();
  if (!mailer) {
    logger.info({ to: payload.to, subject: payload.subject }, 'Email queued (SMTP not configured)');
    return;
  }
  try {
    await mailer.sendMail({
      from: env.EMAIL_FROM,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
  } catch (err) {
    logger.error({ err, to: payload.to, subject: payload.subject }, 'Email delivery failed');
    throw err;
  }
}

registerJobHandler<OutboundEmail>('send_email', deliverEmail);

export async function enqueueEmail(email: Omit<OutboundEmail, 'queuedAt'>): Promise<void> {
  const payload: OutboundEmail = {
    ...email,
    queuedAt: new Date().toISOString(),
  };

  if (env.NODE_ENV === 'test') {
    testOutbox.push(payload);
    return;
  }

  await enqueueBackgroundJob('send_email', payload);
}
