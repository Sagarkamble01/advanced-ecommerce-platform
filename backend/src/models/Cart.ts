import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ICartItem {
  productId: Types.ObjectId;
  variantSku?: string;
  quantity: number;
}

export interface ICart extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  items: ICartItem[];
  promoCode?: string;
  updatedAt: Date;
}

const cartItemSchema = new Schema<ICartItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantSku: { type: String, trim: true, maxlength: 64 },
    quantity: { type: Number, required: true, min: 1, max: 20 },
  },
  { _id: false },
);

const cartSchema = new Schema<ICart>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: { type: [cartItemSchema], default: [] },
    promoCode: { type: String, uppercase: true, trim: true, maxlength: 32 },
  },
  { timestamps: true },
);

export const Cart = mongoose.model<ICart>('Cart', cartSchema);
