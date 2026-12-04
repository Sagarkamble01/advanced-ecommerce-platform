import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded'
  | 'disputed';

export interface IOrderItem {
  productId: Types.ObjectId;
  name: string;
  slug: string;
  sku: string;
  variantName?: string;
  unitPriceCents: number;
  quantity: number;
  imageUrl?: string;
}

export interface IShippingAddress {
  recipientName: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface IOrder extends Document {
  _id: Types.ObjectId;
  orderNumber: string;
  userId: Types.ObjectId;
  items: IOrderItem[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  currency: string;
  promoCode?: string;
  status: OrderStatus;
  shippingAddress: IShippingAddress;
  stripePaymentIntentId?: string;
  stripeCheckoutSessionId?: string;
  idempotencyKey?: string;
  inventoryReleased: boolean;
  paidAt?: Date;
  refundedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true },
    variantName: { type: String, trim: true },
    unitPriceCents: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1 },
    imageUrl: { type: String, trim: true },
  },
  { _id: false },
);

const shippingAddressSchema = new Schema<IShippingAddress>(
  {
    recipientName: { type: String, required: true, trim: true, maxlength: 80 },
    line1: { type: String, required: true, trim: true, maxlength: 140 },
    line2: { type: String, trim: true, maxlength: 140 },
    city: { type: String, required: true, trim: true, maxlength: 80 },
    state: { type: String, required: true, trim: true, maxlength: 80 },
    postalCode: { type: String, required: true, trim: true, maxlength: 24 },
    country: { type: String, required: true, trim: true, maxlength: 2, uppercase: true },
  },
  { _id: false },
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [orderItemSchema], required: true },
    subtotalCents: { type: Number, required: true, min: 0 },
    discountCents: { type: Number, required: true, min: 0, default: 0 },
    shippingCents: { type: Number, required: true, min: 0, default: 0 },
    taxCents: { type: Number, required: true, min: 0, default: 0 },
    totalCents: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: 'usd', lowercase: true },
    promoCode: { type: String, uppercase: true, trim: true },
    status: {
      type: String,
      enum: [
        'pending_payment',
        'paid',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded',
        'disputed',
      ],
      default: 'pending_payment',
    },
    shippingAddress: { type: shippingAddressSchema, required: true },
    stripePaymentIntentId: { type: String, unique: true, sparse: true },
    stripeCheckoutSessionId: { type: String, sparse: true },
    idempotencyKey: { type: String, unique: true, sparse: true },
    inventoryReleased: { type: Boolean, default: false },
    paidAt: { type: Date },
    refundedAt: { type: Date },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
