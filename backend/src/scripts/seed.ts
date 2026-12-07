import { logger } from '../config/logger.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/crypto.js';

export const SEED_PRODUCTS = [
  {
    name: 'Volterra Alabaster Sculpted Vessel',
    slug: 'volterra-alabaster-vessel',
    sku: 'ML-HO-101',
    description:
      'Hand-turned from a single block of luminous Tuscan alabaster, finished with a satin ivory polish and subtle champagne brass collar.',
    craftsmanshipNotes: 'Carved in Volterra, Italy. Each natural vein pattern is singular.',
    priceCents: 38000,
    compareAtPriceCents: 44000,
    category: 'home-objects',
    collectionName: 'Atelier Ivory',
    stock: 18,
    featured: true,
    ratingAvg: 4.9,
    reviewCount: 24,
    images: [{ url: '/images/alabaster-vessel.png', alt: 'Volterra Alabaster Sculpted Vessel' }],
    variants: [
      { name: 'Warm Ivory (28cm)', sku: 'ML-HO-101-IV', priceCents: 38000, stock: 12, colorHex: '#F4EFE6' },
      { name: 'Champagne Gold Collar (34cm)', sku: 'ML-HO-101-CG', priceCents: 46000, stock: 6, colorHex: '#C9A24B' },
    ],
  },
  {
    name: 'Como Silk & Cashmere Throw',
    slug: 'como-silk-cashmere-throw',
    sku: 'ML-HO-102',
    description:
      'Double-faced mulberry silk and Grade-A Mongolian cashmere woven on heritage shuttle looms for weightless warmth.',
    craftsmanshipNotes: 'Woven in Como with hand-knotted fringe.',
    priceCents: 52000,
    category: 'home-objects',
    collectionName: 'Atelier Ivory',
    stock: 14,
    featured: true,
    ratingAvg: 5.0,
    reviewCount: 19,
    images: [{ url: '/images/cashmere-throw.png', alt: 'Como Silk & Cashmere Throw' }],
    variants: [
      { name: 'Porcelain White', sku: 'ML-HO-102-PW', priceCents: 52000, stock: 9, colorHex: '#FAFAF7' },
      { name: 'Mist Silver', sku: 'ML-HO-102-MS', priceCents: 52000, stock: 5, colorHex: '#E5E7EB' },
    ],
  },
  {
    name: 'Ambre Lumière Extrait de Parfum',
    slug: 'ambre-lumiere-extrait',
    sku: 'ML-FR-201',
    description:
      'Radiant white iris, Calabrian bergamot, and sunlit ambergris bottled in hand-beveled crystal with a brushed gold cap.',
    craftsmanshipNotes: 'Macerated in Grasse, France at 30% extrait concentration.',
    priceCents: 29500,
    category: 'fragrance',
    collectionName: 'Solaire Signature',
    stock: 26,
    featured: true,
    ratingAvg: 4.8,
    reviewCount: 37,
    images: [{ url: '/images/ambre-parfum.png', alt: 'Ambre Lumière Extrait de Parfum' }],
    variants: [
      { name: '50 ml Crystal Flacon', sku: 'ML-FR-201-50', priceCents: 29500, stock: 18, colorHex: '#F3E5AB' },
      { name: '100 ml Atelier Edition', sku: 'ML-FR-201-100', priceCents: 42000, stock: 8, colorHex: '#C9A24B' },
    ],
  },
  {
    name: 'Vendôme Calfskin Structured Tote',
    slug: 'vendome-calfskin-tote',
    sku: 'ML-LG-301',
    description:
      'Full-grain French box calfskin silhouette lined in ivory suede with solid brass feet and an interior zip folio.',
    craftsmanshipNotes: 'Saddle-stitched by master leatherworkers.',
    priceCents: 89000,
    compareAtPriceCents: 98000,
    category: 'leather-goods',
    collectionName: 'Parisian Archive',
    stock: 9,
    featured: true,
    ratingAvg: 4.9,
    reviewCount: 15,
    images: [{ url: '/images/atelier-tote.png', alt: 'Vendôme Calfskin Structured Tote' }],
    variants: [
      { name: 'Chalk Ivory', sku: 'ML-LG-301-CI', priceCents: 89000, stock: 5, colorHex: '#F7F4EE' },
      { name: 'Champagne Sand', sku: 'ML-LG-301-CS', priceCents: 89000, stock: 4, colorHex: '#D8C39E' },
    ],
  },
  {
    name: 'Brushed Brass Atelier Table Lamp',
    slug: 'brushed-brass-table-lamp',
    sku: 'ML-HO-103',
    description:
      'Architectural spun-brass dome table lamp engineered for glare-free warm ambient illumination.',
    craftsmanshipNotes: 'Hand-brushed solid brass with weighted marble core.',
    priceCents: 64000,
    category: 'home-objects',
    collectionName: 'Solaire Signature',
    stock: 11,
    featured: false,
    ratingAvg: 4.7,
    reviewCount: 11,
    images: [{ url: '/images/brass-lamp.png', alt: 'Brushed Brass Atelier Table Lamp' }],
    variants: [],
  },
  {
    name: 'Roman Travertine Valet Tray',
    slug: 'roman-travertine-valet-tray',
    sku: 'ML-HO-104',
    description:
      'Honed silver-ivory travertine valet tray milled with a beveled gallery edge for watches, keys, and objet.',
    craftsmanshipNotes: 'Quarried in Tivoli, sealed with matte food-safe mineral wax.',
    priceCents: 18500,
    category: 'home-objects',
    collectionName: 'Atelier Ivory',
    stock: 32,
    featured: false,
    ratingAvg: 4.8,
    reviewCount: 28,
    images: [{ url: '/images/travertine-tray.png', alt: 'Roman Travertine Valet Tray' }],
    variants: [],
  },
];

export async function ensureSeedData(): Promise<void> {
  const count = await Product.countDocuments();
  if (count === 0) {
    await Product.insertMany(SEED_PRODUCTS);
    logger.info({ count: SEED_PRODUCTS.length }, 'Seeded Maison Lumière catalog');
  }

  const adminEmail = 'admin@maisonlumiere.example';
  const adminExists = await User.exists({ email: adminEmail });
  if (!adminExists) {
    await User.create({
      email: adminEmail,
      name: 'Maison Concierge Admin',
      passwordHash: await hashPassword('AdminLuxury2026!'),
      role: 'admin',
      emailVerified: true,
    });
  }

  const customerEmail = 'customer@maisonlumiere.example';
  const customerExists = await User.exists({ email: customerEmail });
  if (!customerExists) {
    await User.create({
      email: customerEmail,
      name: 'Camille Laurent',
      passwordHash: await hashPassword('CustomerLuxury2026!'),
      role: 'customer',
      emailVerified: true,
    });
  }
}

if (process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js')) {
  void (async () => {
    const { connectDatabase, disconnectDatabase } = await import('../config/db.js');
    await connectDatabase();
    await ensureSeedData();
    await disconnectDatabase();
  })();
}
