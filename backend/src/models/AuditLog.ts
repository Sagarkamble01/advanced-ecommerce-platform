import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IAuditLog extends Document {
  actorId?: Types.ObjectId;
  actorRole: 'customer' | 'admin' | 'system' | 'anonymous';
  action: string;
  resourceType: string;
  resourceId?: string;
  ip?: string;
  userAgent?: string;
  status: 'success' | 'failure';
  metadata?: Record<string, string | number | boolean>;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    actorRole: {
      type: String,
      enum: ['customer', 'admin', 'system', 'anonymous'],
      default: 'anonymous',
    },
    action: { type: String, required: true, index: true, maxlength: 80 },
    resourceType: { type: String, required: true, maxlength: 60 },
    resourceId: { type: String, maxlength: 80 },
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 256 },
    status: { type: String, enum: ['success', 'failure'], required: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
