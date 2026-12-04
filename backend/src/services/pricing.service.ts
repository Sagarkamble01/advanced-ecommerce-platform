import type { IProduct } from '../models/Product.js';

export type PriceableProduct = Pick<IProduct, 'sku' | 'priceCents' | 'stock' | 'variants'>;

export interface PricedCartItem {
  productId: string;
  name: string;
  slug: string;
  sku: string;
  variantName?: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  availableStock: number;
  imageUrl?: string;
}

export interface ServerQuote {
  items: PricedCartItem[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  promoCode?: string;
}

const PROMO_RATES: Record<string, number> = {
  LUMIERE10: 0.1,
  ATELIER15: 0.15,
};

export function resolveItemPricing(product: PriceableProduct, variantSku?: string): {
  sku: string;
  variantName?: string;
  unitPriceCents: number;
  stock: number;
} {
  if (variantSku && product.variants.length > 0) {
    const variant = product.variants.find((v) => v.sku === variantSku);
    if (variant) {
      return {
        sku: variant.sku,
        variantName: variant.name,
        unitPriceCents: variant.priceCents,
        stock: variant.stock,
      };
    }
  }
  return {
    sku: product.sku,
    unitPriceCents: product.priceCents,
    stock: product.stock,
  };
}

export function calculateOrderTotals(
  items: PricedCartItem[],
  promoCode?: string,
): ServerQuote {
  const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const normalizedPromo = promoCode?.trim().toUpperCase();
  const rate = normalizedPromo ? (PROMO_RATES[normalizedPromo] ?? 0) : 0;
  const discountCents = rate > 0 ? Math.round(subtotalCents * rate) : 0;
  const discountedSubtotal = Math.max(0, subtotalCents - discountCents);

  // Complimentary insured courier over $250 (25000 cents), otherwise $18 flat
  const shippingCents = discountedSubtotal === 0 || discountedSubtotal >= 25000 ? 0 : 1800;
  // Standard 8.25% luxury sales tax on discounted subtotal
  const taxCents = Math.round(discountedSubtotal * 0.0825);
  const totalCents = discountedSubtotal + shippingCents + taxCents;

  return {
    items,
    subtotalCents,
    discountCents,
    shippingCents,
    taxCents,
    totalCents,
    promoCode: rate > 0 ? normalizedPromo : undefined,
  };
}
