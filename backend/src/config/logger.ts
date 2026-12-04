import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'req.headers["stripe-signature"]',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      '*.secret',
      '*.apiKey',
      '*.cardNumber',
      '*.cvc',
    ],
    censor: '[REDACTED]',
  },
  base: { service: 'maison-lumiere-api', env: env.NODE_ENV },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export async function emitSecurityAlert(event: string, details: Record<string, unknown>): Promise<void> {
  logger.warn({ alert: event, ...details }, 'Security event triggered');
  if (env.ALERT_WEBHOOK_URL) {
    try {
      await fetch(env.ALERT_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ event, details, timestamp: new Date().toISOString() }),
        signal: AbortSignal.timeout(3000),
      });
    } catch (err) {
      logger.error({ err }, 'Failed to deliver security alert webhook');
    }
  }
}
