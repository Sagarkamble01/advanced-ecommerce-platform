'use client';

import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch } from '@/lib/api';
import { formatPrice } from '@/lib/format';

export default function CartPage() {
  const { user, loading, cart, refreshCart } = useAuth();
  const { notify } = useToast();
  const [promoInput, setPromoInput] = useState('');
  const [busySku, setBusySku] = useState<string | null>(null);

  async function updateQty(productId: string, sku: string, quantity: number) {
    setBusySku(sku);
    try {
      await apiFetch('/cart/items', {
        method: 'PUT',
        body: JSON.stringify({ productId, variantSku: sku, quantity }),
      });
      await refreshCart();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update quantity.', 'error');
    } finally {
      setBusySku(null);
    }
  }

  async function removeItem(productId: string, sku: string) {
    setBusySku(sku);
    try {
      await apiFetch(`/cart/items/${productId}?variantSku=${encodeURIComponent(sku)}`, {
        method: 'DELETE',
      });
      await refreshCart();
      notify('Removed from bag.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to remove item.', 'error');
    } finally {
      setBusySku(null);
    }
  }

  async function applyPromo(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/cart/promo', {
        method: 'POST',
        body: JSON.stringify({ promoCode: promoInput }),
      });
      await refreshCart();
      notify('Privilege code applied.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Invalid privilege code.', 'error');
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-14 space-y-4">
        <div className="h-8 w-48 rounded skeleton-shimmer" />
        <div className="h-44 rounded-2xl skeleton-shimmer" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20">
        <div className="rounded-3xl border border-[#E5E7EB] bg-[#FAFAF7] p-10 text-center space-y-4">
          <ShoppingBag className="h-10 w-10 text-[#C9A24B] mx-auto" />
          <h1 className="font-serif text-3xl text-[#0F172A]">Sign In to Access Your Bag</h1>
          <p className="text-sm text-[#475569]">
            Your curated selections are securely synchronized with your Maison account.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              href="/login?next=/cart"
              className="rounded-full bg-[#2563EB] px-7 py-3 text-sm font-medium text-white hover:bg-[#1D4ED8]"
            >
              Sign In
            </Link>
            <Link
              href="/shop"
              className="rounded-full border border-[#E5E7EB] bg-white px-7 py-3 text-sm font-medium text-[#0F172A]"
            >
              Explore Shop
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const items = cart?.items ?? [];

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <Breadcrumbs items={[{ label: 'Shopping Bag' }]} />
      <h1 className="font-serif text-3xl sm:text-4xl text-[#0F172A] mb-8">Your Shopping Bag</h1>

      {items.length === 0 ? (
        <div className="rounded-3xl border border-[#E5E7EB] bg-[#FAFAF7] p-12 text-center space-y-4">
          <p className="font-serif text-2xl text-[#0F172A]">Your bag is currently empty</p>
          <p className="text-sm text-[#475569]">
            Discover sculptural alabaster, fine calfskin, and signature extraits.
          </p>
          <Link
            href="/shop"
            className="inline-block rounded-full bg-[#2563EB] px-8 py-3 text-sm font-medium text-white"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 space-y-4">
            {items.map((item) => (
              <div
                key={`${item.productId}-${item.sku}`}
                className="flex flex-col sm:flex-row items-start sm:items-center gap-5 rounded-2xl border border-[#E5E7EB] bg-white p-5"
              >
                <div className="relative h-24 w-24 shrink-0 rounded-xl bg-[#FAFAF7] border border-[#E5E7EB] overflow-hidden">
                  <Image
                    src={item.imageUrl || '/images/alabaster-vessel.png'}
                    alt={item.name}
                    fill
                    className="object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <Link
                    href={`/products/${item.slug}`}
                    className="font-serif text-lg text-[#0F172A] hover:text-[#2563EB]"
                  >
                    {item.name}
                  </Link>
                  {item.variantName && (
                    <p className="text-xs text-[#475569] mt-0.5">{item.variantName}</p>
                  )}
                  <p className="text-sm font-medium text-[#0F172A] mt-1">
                    {formatPrice(item.unitPriceCents)}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#FAFAF7]">
                    <button
                      type="button"
                      disabled={busySku === item.sku || item.quantity <= 1}
                      onClick={() => void updateQty(item.productId, item.sku, item.quantity - 1)}
                      aria-label="Decrease quantity"
                      className="p-2 text-[#0F172A] disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-3 text-xs font-semibold text-[#0F172A]">{item.quantity}</span>
                    <button
                      type="button"
                      disabled={busySku === item.sku || item.quantity >= item.availableStock}
                      onClick={() => void updateQty(item.productId, item.sku, item.quantity + 1)}
                      aria-label="Increase quantity"
                      className="p-2 text-[#0F172A] disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="w-20 text-right text-sm font-semibold text-[#0F172A]">
                    {formatPrice(item.lineTotalCents)}
                  </p>

                  <button
                    type="button"
                    onClick={() => void removeItem(item.productId, item.sku)}
                    aria-label={`Remove ${item.name}`}
                    className="rounded-lg p-2 text-[#94A3B8] hover:text-[#991B1B] hover:bg-[#FEF2F2] transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <aside className="lg:col-span-4">
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-6 space-y-5">
              <h2 className="font-serif text-2xl text-[#0F172A]">Order Summary</h2>

              <form onSubmit={applyPromo} className="flex gap-2">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="Promo (e.g. LUMIERE10)"
                  aria-label="Promo code"
                  className="flex-1 rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs text-[#0F172A]"
                />
                <button
                  type="submit"
                  className="rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] hover:border-[#C9A24B]"
                >
                  Apply
                </button>
              </form>

              <dl className="space-y-2.5 text-sm border-t border-[#E5E7EB] pt-4">
                <div className="flex justify-between">
                  <dt>Subtotal</dt>
                  <dd className="font-medium text-[#0F172A]">
                    {formatPrice(cart?.subtotalCents ?? 0)}
                  </dd>
                </div>
                {(cart?.discountCents ?? 0) > 0 && (
                  <div className="flex justify-between text-[#065F46]">
                    <dt>Privilege ({cart?.promoCode})</dt>
                    <dd>-{formatPrice(cart?.discountCents ?? 0)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt>Insured Courier</dt>
                  <dd className="font-medium text-[#0F172A]">
                    {(cart?.shippingCents ?? 0) === 0
                      ? 'Complimentary'
                      : formatPrice(cart?.shippingCents ?? 0)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>Estimated Tax</dt>
                  <dd className="font-medium text-[#0F172A]">
                    {formatPrice(cart?.taxCents ?? 0)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[#E5E7EB] pt-3 text-base font-semibold text-[#0F172A]">
                  <dt>Total</dt>
                  <dd>{formatPrice(cart?.totalCents ?? 0)}</dd>
                </div>
              </dl>

              <Link
                href="/checkout"
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#2563EB] py-3.5 text-sm font-medium text-white hover:bg-[#1D4ED8] transition"
              >
                Proceed to Checkout
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
