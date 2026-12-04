import type { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
    });
    return;
  }

  if (err instanceof Error) {
    if (err.message === 'CORS_ORIGIN_DENIED') {
      res.status(403).json({
        error: { code: 'CORS_DENIED', message: 'Origin is not permitted.' },
      });
      return;
    }
    if (err.message === 'INVALID_FILE_TYPE' || err.message === 'INVALID_IMAGE_MAGIC_BYTES') {
      res.status(400).json({
        error: { code: 'INVALID_UPLOAD', message: 'Only valid PNG, JPEG, or WebP images are allowed.' },
      });
      return;
    }
    if ('code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: { code: 'FILE_TOO_LARGE', message: 'Uploaded file exceeds the maximum allowed size.' },
      });
      return;
    }
    if ('type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({
        error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' },
      });
      return;
    }
  }

  logger.error({ err, path: req.originalUrl, method: req.method }, 'Unhandled API error');

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred. Please try again later.',
    },
  });
}
