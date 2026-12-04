import mongoose, { Schema, type Document } from 'mongoose';

export interface IWebhookEvent extends Document {
  eventId: string;
  type: string;
  status: 'processing' | 'processed' | 'ignored' | 'failed';
  processedAt: Date;
}

const webhookEventSchema = new Schema<IWebhookEvent>(
  {
    eventId: { type: String, required: true, unique: true },
    type: { type: String, required: true },
    status: {
      type: String,
      enum: ['processing', 'processed', 'ignored', 'failed'],
      default: 'processing',
    },
    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const WebhookEvent = mongoose.model<IWebhookEvent>('WebhookEvent', webhookEventSchema);
