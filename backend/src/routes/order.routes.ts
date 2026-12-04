import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { Order } from '../models/Order.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const orderRouter = Router();
orderRouter.use(requireAuth);

orderRouter.get('/', asyncHandler(async (req: Request, res: Response) => {
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
  const filter: Record<string, unknown> = { userId: req.user!.id };
  if (cursor && mongoose.Types.ObjectId.isValid(cursor)) {
    filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };
  }

  const docs = await Order.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(21)
    .select(
      '_id orderNumber items subtotalCents discountCents shippingCents taxCents totalCents currency status shippingAddress paidAt createdAt',
    )
    .lean();

  const hasMore = docs.length > 20;
  const orders = hasMore ? docs.slice(0, 20) : docs;
  const nextCursor = hasMore ? orders[orders.length - 1]?._id.toString() : null;

  res.status(200).json({ orders, nextCursor });
}));

orderRouter.get('/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid order ID.' } });
    return;
  }

  // Strictly scoped to authenticated user ID (IDOR prevention)
  const order = await Order.findOne({ _id: id, userId: req.user!.id })
    .select(
      '_id orderNumber items subtotalCents discountCents shippingCents taxCents totalCents currency promoCode status shippingAddress paidAt refundedAt createdAt',
    )
    .lean();

  if (!order) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found.' } });
    return;
  }

  res.status(200).json({ order });
}));
