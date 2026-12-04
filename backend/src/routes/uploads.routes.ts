import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request, type Response } from 'express';
import { env } from '../config/env.js';

export const uploadsRouter = Router();

const SAFE_FILENAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;

uploadsRouter.get('/:filename', async (req: Request, res: Response) => {
  const filename = String(req.params.filename || '');
  if (!SAFE_FILENAME_RE.test(filename)) {
    res.status(400).json({ error: { code: 'INVALID_FILENAME', message: 'Invalid asset path.' } });
    return;
  }

  const uploadRoot = path.resolve(env.UPLOAD_DIR);
  const fullPath = path.join(uploadRoot, filename);
  if (!fullPath.startsWith(uploadRoot + path.sep) || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Asset not found.' } });
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(fullPath);
});
