import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { saveValidatedImage, uploadImageMiddleware } from '../middleware/upload.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { Review } from '../models/Review.js';
import { recordAudit } from '../services/audit.service.js';
import {
  getCachedOrFetch,
  getCatalogCacheVersion,
  invalidateCatalogCache,
} from '../services/cache.service.js';
import { escapeRegex, sanitizePlainText } from '../utils/sanitize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const productRouter = Router();

const searchRateLimit = rateLimit({
  keyPrefix: 'search',
  windowSeconds: 60,
  maxRequests: 80,
});

const reviewRateLimit = rateLimit({
  keyPrefix: 'review',
  windowSeconds: 60 * 60,
  maxRequests: 15,
});

const listQuerySchema = z.object({
  category: z.string().max(60).optional(),
  collection: z.string().max(80).optional(),
  featured: z.enum(['true', 'false']).optional(),
  search: z.string().max(100).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'rating']).optional().default('newest'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
});

const createProductSchema = z.object({
  name: z.string().min(2).max(140),
  slug: z
    .string()
    .min(2)
    .max(140)
    .regex(/^[a-z0-9-]+$/),
  sku: z.string().min(2).max(64),
  description: z.string().min(10).max(4000),
  craftsmanshipNotes: z.string().max(1500).optional(),
  priceCents: z.number().int().positive(),
  compareAtPriceCents: z.number().int().positive().optional(),
  category: z.string().min(2).max(60),
  collectionName: z.string().min(2).max(80),
  stock: z.number().int().min(0),
  featured: z.boolean().optional().default(false),
  images: z
    .array(z.object({ url: z.string().min(1).max(500), alt: z.string().min(1).max(160) }))
    .max(8)
    .default([]),
  variants: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        sku: z.string().min(2).max(64),
        priceCents: z.number().int().positive(),
        stock: z.number().int().min(0),
        colorHex: z.string().max(16).optional(),
      }),
    )
    .max(12)
    .default([]),
});

const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});

const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().min(2).max(120),
  comment: z.string().min(5).max(1500),
});

productRouter.get('/', searchRateLimit, validateQuery(listQuerySchema), asyncHandler(async (_req: Request, res: Response) => {
  const q = res.locals.validatedQuery as z.infer<typeof listQuerySchema>;
  const cacheVersion = await getCatalogCacheVersion();
  const cacheKey = `cache:catalog:v${cacheVersion}:${JSON.stringify(q)}`;

  const { data } = await getCachedOrFetch(cacheKey, 60, async () => {
    const filter: Record<string, unknown> = { isActive: true };

    if (q.category) filter.category = q.category.toLowerCase();
    if (q.collection) filter.collectionName = q.collection;
    if (q.featured === 'true') filter.featured = true;

    if (q.minPrice !== undefined || q.maxPrice !== undefined) {
      const priceRange: Record<string, number> = {};
      if (q.minPrice !== undefined) priceRange.$gte = q.minPrice;
      if (q.maxPrice !== undefined) priceRange.$lte = q.maxPrice;
      filter.priceCents = priceRange;
    }

    if (q.search && q.search.trim().length > 0) {
      const safeTerm = escapeRegex(q.search.trim());
      filter.$or = [
        { name: { $regex: safeTerm, $options: 'i' } },
        { description: { $regex: safeTerm, $options: 'i' } },
        { collectionName: { $regex: safeTerm, $options: 'i' } },
      ];
    }

    if (q.cursor && mongoose.Types.ObjectId.isValid(q.cursor)) {
      filter._id = { $lt: new mongoose.Types.ObjectId(q.cursor) };
    }

    const sortMap: Record<string, Record<string, 1 | -1>> = {
      newest: { _id: -1 },
      price_asc: { priceCents: 1, _id: -1 },
      price_desc: { priceCents: -1, _id: -1 },
      rating: { ratingAvg: -1, _id: -1 },
    };

    const docs = await Product.find(filter)
      .sort(sortMap[q.sort] ?? { _id: -1 })
      .limit(q.limit + 1)
      .select(
        '_id name slug sku description priceCents compareAtPriceCents category collectionName stock images featured ratingAvg reviewCount variants',
      )
      .lean();

    const hasMore = docs.length > q.limit;
    const items = hasMore ? docs.slice(0, q.limit) : docs;
    const nextCursor = hasMore ? items[items.length - 1]?._id.toString() : null;
    return { items, nextCursor };
  });

  res.status(200).json(data);
}));

productRouter.get('/:slug', asyncHandler(async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const cacheVersion = await getCatalogCacheVersion();
  const cacheKey = `cache:product:v${cacheVersion}:${slug}`;

  const { data } = await getCachedOrFetch(cacheKey, 60, async () => {
    const product = await Product.findOne({ slug, isActive: true }).lean();
    if (!product) return null;

    const [reviews, related] = await Promise.all([
      Review.find({ productId: product._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .select('_id authorName rating title comment verifiedPurchase createdAt')
        .lean(),
      Product.find({
        category: product.category,
        _id: { $ne: product._id },
        isActive: true,
      })
        .limit(4)
        .select('_id name slug priceCents category images ratingAvg reviewCount')
        .lean(),
    ]);

    return { product, reviews, related };
  });

  if (!data) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
    return;
  }

  res.status(200).json(data);
}));

productRouter.post(
  '/:id/reviews',
  requireAuth,
  reviewRateLimit,
  validateBody(createReviewSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const productId = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid product ID.' } });
      return;
    }

    const product = await Product.findOne({ _id: productId, isActive: true });
    if (!product) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
      return;
    }

    const existing = await Review.findOne({ productId, userId: req.user!.id }).lean();
    if (existing) {
      res.status(409).json({
        error: { code: 'REVIEW_EXISTS', message: 'You have already reviewed this item.' },
      });
      return;
    }

    const verifiedPurchase = Boolean(
      await Order.exists({
        userId: req.user!.id,
        status: { $in: ['paid', 'processing', 'shipped', 'delivered'] },
        'items.productId': product._id,
      }),
    );

    const review = await Review.create({
      productId: product._id,
      userId: req.user!.id,
      authorName: sanitizePlainText(req.user!.name),
      rating: req.body.rating,
      title: sanitizePlainText(req.body.title),
      comment: sanitizePlainText(req.body.comment),
      verifiedPurchase,
    });

    const stats = await Review.aggregate<{ avg: number; count: number }>([
      { $match: { productId: product._id } },
      { $group: { _id: '$productId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    if (stats[0]) {
      product.ratingAvg = Math.round(stats[0].avg * 10) / 10;
      product.reviewCount = stats[0].count;
      await product.save();
    }
    await invalidateCatalogCache();

    res.status(201).json({ review });
  }),
);

productRouter.post(
  '/',
  requireAuth,
  requireRole('admin'),
  validateBody(createProductSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const data = req.body as z.infer<typeof createProductSchema>;
    const createdProduct = await Product.create({
      ...data,
      name: sanitizePlainText(data.name),
      description: sanitizePlainText(data.description),
      craftsmanshipNotes: data.craftsmanshipNotes
        ? sanitizePlainText(data.craftsmanshipNotes)
        : undefined,
      category: data.category.toLowerCase(),
    });

    await recordAudit({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_PRODUCT_CREATED',
      resourceType: 'product',
      resourceId: createdProduct._id.toString(),
      status: 'success',
      metadata: { priceCents: createdProduct.priceCents, sku: createdProduct.sku },
      req,
    });
    await invalidateCatalogCache();

    res.status(201).json({ product: createdProduct });
  }),
);

productRouter.patch(
  '/:id',
  requireAuth,
  requireRole('admin'),
  validateBody(updateProductSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid product ID.' } });
      return;
    }

    const before = await Product.findById(id).select('priceCents').lean();
    if (!before) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
      return;
    }

    const update = { ...req.body } as Record<string, unknown>;
    if (typeof update.name === 'string') update.name = sanitizePlainText(update.name);
    if (typeof update.description === 'string') {
      update.description = sanitizePlainText(update.description);
    }

    const updatedProduct = await Product.findByIdAndUpdate(id, { $set: update }, { new: true }).lean();

    await recordAudit({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action:
        update.priceCents !== undefined && update.priceCents !== before.priceCents
          ? 'ADMIN_PRODUCT_PRICE_CHANGED'
          : 'ADMIN_PRODUCT_UPDATED',
      resourceType: 'product',
      resourceId: id,
      status: 'success',
      metadata:
        update.priceCents !== undefined
          ? { oldPriceCents: before.priceCents, newPriceCents: Number(update.priceCents) }
          : undefined,
      req,
    });
    await invalidateCatalogCache();

    res.status(200).json({ product: updatedProduct });
  }),
);

productRouter.delete(
  '/:id',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid product ID.' } });
      return;
    }

    const product = await Product.findByIdAndUpdate(id, { $set: { isActive: false } }, { new: true });
    if (!product) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
      return;
    }

    await recordAudit({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_PRODUCT_ARCHIVED',
      resourceType: 'product',
      resourceId: id,
      status: 'success',
      req,
    });
    await invalidateCatalogCache();

    res.status(200).json({ message: 'Product archived.' });
  }),
);

productRouter.post(
  '/upload-image',
  requireAuth,
  requireRole('admin'),
  uploadImageMiddleware.single('image'),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: { code: 'NO_FILE', message: 'Image file is required.' } });
      return;
    }
    const filename = await saveValidatedImage(req.file);
    await recordAudit({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_IMAGE_UPLOADED',
      resourceType: 'upload',
      resourceId: filename,
      status: 'success',
      req,
    });
    res.status(201).json({ url: `/api/v1/uploads/${filename}`, filename });
  }),
);
