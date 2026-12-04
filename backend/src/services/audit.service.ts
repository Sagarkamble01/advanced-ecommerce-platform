import type { Request } from 'express';
import type { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import { logger } from '../config/logger.js';

export interface AuditInput {
  actorId?: Types.ObjectId | string;
  actorRole?: 'customer' | 'admin' | 'system' | 'anonymous';
  action: string;
  resourceType: string;
  resourceId?: string;
  status: 'success' | 'failure';
  metadata?: Record<string, string | number | boolean>;
  req?: Request;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await AuditLog.create({
      actorId: input.actorId,
      actorRole: input.actorRole ?? 'anonymous',
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      status: input.status,
      ip: input.req?.ip,
      userAgent: input.req?.get('user-agent')?.slice(0, 256),
      metadata: input.metadata,
    });
  } catch (err) {
    logger.error({ err, action: input.action }, 'Failed to write audit log');
  }
}
