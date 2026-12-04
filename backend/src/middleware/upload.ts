import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { env } from '../config/env.js';

const ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const uploadImageMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

export function detectImageExtensionFromMagicBytes(buf: Buffer): '.png' | '.jpg' | '.webp' | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return '.png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

export async function saveValidatedImage(file: Express.Multer.File): Promise<string> {
  const realExt = detectImageExtensionFromMagicBytes(file.buffer);
  if (!realExt) {
    throw new Error('INVALID_IMAGE_MAGIC_BYTES');
  }

  const uploadRoot = path.resolve(env.UPLOAD_DIR);
  await fs.promises.mkdir(uploadRoot, { recursive: true });

  const safeName = `${crypto.randomUUID()}${realExt}`;
  const targetPath = path.join(uploadRoot, safeName);
  if (!targetPath.startsWith(uploadRoot + path.sep)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }

  await fs.promises.writeFile(targetPath, file.buffer, { flag: 'wx' });
  return safeName;
}
