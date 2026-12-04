import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { clearAuthCookies, requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Cart } from '../models/Cart.js';
import { Product } from '../models/Product.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { User } from '../models/User.js';
import { recordAudit } from '../services/audit.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { decryptField, encryptField } from '../utils/crypto.js';
import { sanitizePlainText } from '../utils/sanitize.js';

export const accountRouter = Router();
accountRouter.use(requireAuth);

const updateProfileSchema = z.object({
  name: z.string().min(2).max(80),
});

const addressSchema = z.object({
  label: z.string().min(1).max(40),
  recipientName: z.string().min(2).max(80),
  line1: z.string().min(3).max(140),
  line2: z.string().max(140).optional(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  postalCode: z.string().min(3).max(24),
  country: z.string().length(2),
  phone: z.string().max(32).optional(),
  isDefault: z.boolean().optional().default(false),
});

accountRouter.get('/profile', asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findOne({ _id: req.user!.id, isDeleted: false })
    .select('_id email name role emailVerified addresses wishlist createdAt')
    .lean();

  if (!user) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Account not found.' } });
    return;
  }

  const addresses = (user.addresses || []).map((addr) => ({
    id: addr._id.toString(),
    label: addr.label,
    recipientName: addr.recipientName,
    line1: addr.line1,
    line2: addr.line2,
    city: addr.city,
    state: addr.state,
    postalCode: addr.postalCode,
    country: addr.country,
    phone: addr.phoneEncrypted ? decryptField(addr.phoneEncrypted) : '',
    isDefault: addr.isDefault,
  }));

  res.status(200).json({
    profile: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      addresses,
      wishlistIds: (user.wishlist || []).map((id) => id.toString()),
    },
  });
}));

accountRouter.patch('/profile', validateBody(updateProfileSchema), asyncHandler(async (req: Request, res: Response) => {
  const name = sanitizePlainText(req.body.name);
  const updated = await User.findOneAndUpdate(
    { _id: req.user!.id, isDeleted: false },
    { $set: { name } },
    { new: true, projection: '_id email name role emailVerified' },
  ).lean();

  if (!updated) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Account not found.' } });
    return;
  }

  res.status(200).json({
    profile: {
      id: updated._id.toString(),
      email: updated.email,
      name: updated.name,
      role: updated.role,
      emailVerified: updated.emailVerified,
    },
  });
}));

accountRouter.post('/addresses', validateBody(addressSchema), asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findOne({ _id: req.user!.id, isDeleted: false });
  if (!user) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Account not found.' } });
    return;
  }

  if (req.body.isDefault) {
    for (const addr of user.addresses) {
      addr.isDefault = false;
    }
  }

  user.addresses.push({
    _id: new mongoose.Types.ObjectId(),
    label: sanitizePlainText(req.body.label),
    recipientName: sanitizePlainText(req.body.recipientName),
    line1: sanitizePlainText(req.body.line1),
    line2: req.body.line2 ? sanitizePlainText(req.body.line2) : undefined,
    city: sanitizePlainText(req.body.city),
    state: sanitizePlainText(req.body.state),
    postalCode: sanitizePlainText(req.body.postalCode),
    country: req.body.country.toUpperCase(),
    phoneEncrypted: req.body.phone ? encryptField(sanitizePlainText(req.body.phone)) : '',
    isDefault: req.body.isDefault || user.addresses.length === 0,
  });

  await user.save();
  const created = user.addresses[user.addresses.length - 1]!;
  res.status(201).json({
    address: {
      id: created._id.toString(),
      label: created.label,
      recipientName: created.recipientName,
      line1: created.line1,
      line2: created.line2,
      city: created.city,
      state: created.state,
      postalCode: created.postalCode,
      country: created.country,
      phone: req.body.phone ? sanitizePlainText(req.body.phone) : '',
      isDefault: created.isDefault,
    },
  });
}));

accountRouter.delete('/addresses/:addressId', asyncHandler(async (req: Request, res: Response) => {
  const addressId = String(req.params.addressId || '');
  if (!mongoose.Types.ObjectId.isValid(addressId)) {
    res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid address ID.' } });
    return;
  }

  // Strictly scoped to authenticated user ID + owned address ID (IDOR prevention)
  const addressObjectId = new mongoose.Types.ObjectId(addressId);
  const updated = await User.findOneAndUpdate(
    { _id: req.user!.id, isDeleted: false, 'addresses._id': addressObjectId },
    { $pull: { addresses: { _id: addressObjectId } } },
    { new: true, projection: '_id' },
  ).lean();

  if (!updated) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Address not found.' } });
    return;
  }

  res.status(200).json({ message: 'Address removed.' });
}));

accountRouter.get('/wishlist', asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findOne({ _id: req.user!.id, isDeleted: false })
    .select('wishlist')
    .populate({
      path: 'wishlist',
      match: { isActive: true },
      select: '_id name slug priceCents compareAtPriceCents category images stock',
    })
    .lean();

  res.status(200).json({ items: user?.wishlist ?? [] });
}));

accountRouter.post('/wishlist/:productId', asyncHandler(async (req: Request, res: Response) => {
  const productId = String(req.params.productId || '');
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid product ID.' } });
    return;
  }

  const productExists = await Product.exists({ _id: productId, isActive: true });
  if (!productExists) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
    return;
  }

  await User.updateOne(
    { _id: req.user!.id, isDeleted: false },
    { $addToSet: { wishlist: new mongoose.Types.ObjectId(productId) } },
  );

  res.status(200).json({ message: 'Added to wishlist.' });
}));

accountRouter.delete('/wishlist/:productId', asyncHandler(async (req: Request, res: Response) => {
  const productId = String(req.params.productId || '');
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid product ID.' } });
    return;
  }

  await User.updateOne(
    { _id: req.user!.id, isDeleted: false },
    { $pull: { wishlist: new mongoose.Types.ObjectId(productId) } },
  );

  res.status(200).json({ message: 'Removed from wishlist.' });
}));

accountRouter.delete('/', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const anonymizedEmail = `deleted_${userId}@redacted.invalid`;

  await User.updateOne(
    { _id: userId },
    {
      $set: {
        email: anonymizedEmail,
        name: 'Deleted Account',
        addresses: [],
        wishlist: [],
        isDeleted: true,
        deletedAt: new Date(),
      },
    },
  );
  await Cart.deleteOne({ userId });
  await RefreshSession.updateMany(
    { userId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } },
  );

  await recordAudit({
    actorId: userId,
    actorRole: req.user!.role,
    action: 'ACCOUNT_DELETED',
    resourceType: 'user',
    resourceId: userId,
    status: 'success',
    req,
  });

  clearAuthCookies(res);
  res.status(200).json({ message: 'Account deleted and personal data anonymized.' });
}));
