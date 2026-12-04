import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Cart } from '../models/Cart.js';
import { Product } from '../models/Product.js';
import {
  calculateOrderTotals,
  resolveItemPricing,
  type PricedCartItem,
} from '../services/pricing.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const cartRouter = Router();
cartRouter.use(requireAuth);

const upsertCartItemSchema = z.object({
  productId: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid product ID'),
  variantSku: z.string().max(64).optional(),
  quantity: z.number().int().min(1).max(20),
});

const promoSchema = z.object({
  promoCode: z.string().trim().max(32),
});

async function buildPricedCartResponse(userId: string) {
  const cart = await Cart.findOne({ userId }).lean();
  if (!cart || cart.items.length === 0) {
    return calculateOrderTotals([], cart?.promoCode);
  }

  const productIds = cart.items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: productIds }, isActive: true }).lean();
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const pricedItems: PricedCartItem[] = [];
  for (const item of cart.items) {
    const product = productMap.get(item.productId.toString());
    if (!product) continue;
    const resolved = resolveItemPricing(product, item.variantSku);
    pricedItems.push({
      productId: product._id.toString(),
      name: product.name,
      slug: product.slug,
      sku: resolved.sku,
      variantName: resolved.variantName,
      unitPriceCents: resolved.unitPriceCents,
      quantity: item.quantity,
      lineTotalCents: resolved.unitPriceCents * item.quantity,
      availableStock: resolved.stock,
      imageUrl: product.images[0]?.url,
    });
  }

  return calculateOrderTotals(pricedItems, cart.promoCode);
}

cartRouter.get('/', asyncHandler(async (req: Request, res: Response) => {
  const quote = await buildPricedCartResponse(req.user!.id);
  res.status(200).json({ cart: quote });
}));

cartRouter.put('/items', validateBody(upsertCartItemSchema), asyncHandler(async (req: Request, res: Response) => {
  const { productId, variantSku, quantity } = req.body;
  const product = await Product.findOne({ _id: productId, isActive: true }).lean();

  if (!product) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
    return;
  }

  const resolved = resolveItemPricing(product, variantSku);
  if (resolved.stock < quantity) {
    res.status(409).json({
      error: { code: 'INSUFFICIENT_STOCK', message: 'Requested quantity exceeds available stock.' },
    });
    return;
  }

  let cart = await Cart.findOne({ userId: req.user!.id });
  if (!cart) {
    cart = new Cart({ userId: req.user!.id, items: [] });
  }

  const existingIdx = cart.items.findIndex(
    (i) => i.productId.toString() === productId && (i.variantSku ?? '') === (variantSku ?? ''),
  );
  if (existingIdx >= 0) {
    cart.items[existingIdx]!.quantity = quantity;
  } else {
    cart.items.push({
      productId: new mongoose.Types.ObjectId(productId),
      variantSku,
      quantity,
    });
  }

  await cart.save();
  const quote = await buildPricedCartResponse(req.user!.id);
  res.status(200).json({ cart: quote });
}));

cartRouter.delete('/items/:productId', asyncHandler(async (req: Request, res: Response) => {
  const productId = String(req.params.productId || '');
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid product ID.' } });
    return;
  }

  const variantSku = typeof req.query.variantSku === 'string' ? req.query.variantSku : undefined;
  const cart = await Cart.findOne({ userId: req.user!.id });
  if (cart) {
    cart.items = cart.items.filter(
      (i) =>
        !(
          i.productId.toString() === productId &&
          (variantSku === undefined || (i.variantSku ?? '') === variantSku)
        ),
    );
    await cart.save();
  }

  const quote2 = await buildPricedCartResponse(req.user!.id);
  res.status(200).json({ cart: quote2 });
}));

cartRouter.post('/promo', validateBody(promoSchema), asyncHandler(async (req: Request, res: Response) => {
  const code = req.body.promoCode.toUpperCase();
  const cart = await Cart.findOneAndUpdate(
    { userId: req.user!.id },
    { $set: { promoCode: code || undefined } },
    { upsert: true, new: true },
  );
  const quote = await buildPricedCartResponse(req.user!.id);
  if (code && !quote.promoCode) {
    cart.promoCode = undefined;
    await cart.save();
    res.status(400).json({ error: { code: 'INVALID_PROMO', message: 'Promo code is invalid.' } });
    return;
  }
  res.status(200).json({ cart: quote });
}));

cartRouter.delete('/', asyncHandler(async (req: Request, res: Response) => {
  await Cart.deleteOne({ userId: req.user!.id });
  res.status(200).json({ cart: calculateOrderTotals([]) });
}));
