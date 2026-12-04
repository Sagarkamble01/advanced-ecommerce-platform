import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IProductVariant {
  name: string;
  sku: string;
  priceCents: number;
  stock: number;
  colorHex?: string;
}

export interface IProductImage {
  url: string;
  alt: string;
}

export interface IProduct extends Document {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  sku: string;
  description: string;
  craftsmanshipNotes?: string;
  priceCents: number;
  compareAtPriceCents?: number;
  category: string;
  collectionName: string;
  variants: IProductVariant[];
  stock: number;
  images: IProductImage[];
  featured: boolean;
  ratingAvg: number;
  reviewCount: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const variantSchema = new Schema<IProductVariant>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    sku: { type: String, required: true, trim: true, maxlength: 64 },
    priceCents: { type: Number, required: true, min: 1 },
    stock: { type: Number, required: true, min: 0 },
    colorHex: { type: String, trim: true, maxlength: 16 },
  },
  { _id: false },
);

const imageSchema = new Schema<IProductImage>(
  {
    url: { type: String, required: true, trim: true, maxlength: 500 },
    alt: { type: String, required: true, trim: true, maxlength: 160 },
  },
  { _id: false },
);

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    craftsmanshipNotes: { type: String, trim: true, maxlength: 1500 },
    priceCents: { type: Number, required: true, min: 1 },
    compareAtPriceCents: { type: Number, min: 1 },
    category: { type: String, required: true, lowercase: true, trim: true, maxlength: 60 },
    collectionName: { type: String, required: true, trim: true, maxlength: 80 },
    variants: { type: [variantSchema], default: [] },
    stock: { type: Number, required: true, min: 0, default: 0 },
    images: { type: [imageSchema], default: [] },
    featured: { type: Boolean, default: false, index: true },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

productSchema.index({ category: 1, priceCents: 1 });
productSchema.index({ name: 'text', description: 'text', category: 'text', collectionName: 'text' });

export const Product = mongoose.model<IProduct>('Product', productSchema);
