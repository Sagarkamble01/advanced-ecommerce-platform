import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { getStripeClient } from '../config/stripe.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AuditLog } from '../models/AuditLog.js';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { recordAudit } from '../services/audit.service.js';
import { getCachedOrFetch } from '../services/cache.service.js';
import { getSystemMetricsSnapshot } from '../services/metrics.service.js';
import { releaseOrderInventory } from '../services/order.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

const updateRoleSchema = z.object({
  role: z.enum(['customer', 'admin']),
});

const updateOrderStatusSchema = z.object({
  status: z.enum(['pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled']),
});

adminRouter.get('/analytics', asyncHandler(async (_req: Request, res: Response) => {
  const { data } = await getCachedOrFetch('cache:admin:analytics', 30, async () => {
    const [revenueAgg, orderCount, customerCount, lowStockProducts] = await Promise.all([
      Order.aggregate<{ totalRevenueCents: number; paidOrders: number }>([
        { $match: { status: { $in: ['paid', 'processing', 'shipped', 'delivered'] } } },
        {
          $group: {
            _id: null,
            totalRevenueCents: { $sum: '$totalCents' },
            paidOrders: { $sum: 1 },
          },
        },
      ]),
      Order.countDocuments(),
      User.countDocuments({ role: 'customer', isDeleted: false }),
      Product.find({ isActive: true, stock: { $lte: 5 } })
        .select('_id name sku stock')
        .limit(10)
        .lean(),
    ]);

    return {
      totalRevenueCents: revenueAgg[0]?.totalRevenueCents ?? 0,
      paidOrders: revenueAgg[0]?.paidOrders ?? 0,
      totalOrders: orderCount,
      customerCount,
      lowStockProducts,
    };
  });

  res.status(200).json({ analytics: data });
}));

adminRouter.get('/metrics', asyncHandler(async (_req: Request, res: Response) => {
  const metrics = await getSystemMetricsSnapshot();
  res.status(200).json({ metrics });
}));

adminRouter.get('/users', asyncHandler(async (_req: Request, res: Response) => {
  const users = await User.find({ isDeleted: false })
    .sort({ createdAt: -1 })
    .limit(100)
    .select('_id email name role emailVerified createdAt')
    .lean();

  res.status(200).json({ users });
}));

adminRouter.patch(
  '/users/:id/role',
  validateBody(updateRoleSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid user ID.' } });
      return;
    }

    if (id === req.user!.id) {
      res.status(400).json({
        error: { code: 'SELF_ROLE_CHANGE', message: 'Administrators cannot alter their own role.' },
      });
      return;
    }

    const updated = await User.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: { role: req.body.role } },
      { new: true, projection: '_id email name role' },
    ).lean();

    if (!updated) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }

    await recordAudit({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_ROLE_CHANGED',
      resourceType: 'user',
      resourceId: id,
      status: 'success',
      metadata: { newRole: req.body.role },
      req,
    });

    res.status(200).json({ user: updated });
  }),
);

adminRouter.get('/orders', asyncHandler(async (_req: Request, res: Response) => {
  const orders = await Order.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .select('_id orderNumber userId totalCents status createdAt paidAt items')
    .lean();

  res.status(200).json({ orders });
}));

adminRouter.patch(
  '/orders/:id/status',
  validateBody(updateOrderStatusSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid order ID.' } });
      return;
    }

    const order = await Order.findByIdAndUpdate(
      id,
      { $set: { status: req.body.status } },
      { new: true },
    ).lean();

    if (!order) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found.' } });
      return;
    }

    await recordAudit({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_ORDER_STATUS_UPDATED',
      resourceType: 'order',
      resourceId: id,
      status: 'success',
      metadata: { status: req.body.status },
      req,
    });

    res.status(200).json({ order });
  }),
);

adminRouter.get('/audit-logs', asyncHandler(async (_req: Request, res: Response) => {
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
  res.status(200).json({ logs });
}));

adminRouter.post(
  '/orders/:id/refund',
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid order ID.' } });
      return;
    }

    const order = await Order.findById(id);
    if (!order || !['paid', 'processing', 'shipped', 'delivered'].includes(order.status)) {
      res.status(400).json({
        error: { code: 'REFUND_NOT_ELIGIBLE', message: 'Order is not eligible for refund.' },
      });
      return;
    }

    const stripe = getStripeClient();
    if (!stripe || !order.stripePaymentIntentId) {
      res.status(503).json({
        error: { code: 'PAYMENTS_UNAVAILABLE', message: 'Stripe is unavailable to process refund.' },
      });
      return;
    }

    await stripe.refunds.create({ payment_intent: order.stripePaymentIntentId });
    order.status = 'refunded';
    order.refundedAt = new Date();
    await order.save();
    await releaseOrderInventory(order._id.toString());

    await recordAudit({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_ORDER_REFUNDED',
      resourceType: 'order',
      resourceId: id,
      status: 'success',
      metadata: { totalCents: order.totalCents },
      req,
    });

    res.status(200).json({ order });
  }),
);
