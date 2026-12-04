import express, { type Express, type Request, type Response } from 'express';
import { env } from './config/env.js';

export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'maison-lumiere-api',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/ready', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ready',
      timestamp: new Date().toISOString(),
    });
  });

  return app;
}
