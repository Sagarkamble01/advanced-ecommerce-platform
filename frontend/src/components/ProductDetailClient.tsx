'use client';

import { Heart, ShieldCheck, Star, Truck } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { ProductCard } from '@/components/ProductCard';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch, type ProductDTO } from '@/lib/api';
import { formatDate, formatPrice } from '@/lib/format';

export interface ReviewDTO {
  _id: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export function ProductDetailClient({
  product,
  initialReviews,
  related,
}: {
  product: ProductDTO;
  initialReviews: ReviewDTO[];
  related: ProductDTO[];
}) {
  const router = useRouter();
  const { user, refreshCart } = useAuth();
  const { notify } = useToast();

  const [selectedVariantSku, setSelectedVariantSku] = useState<string>(
    product.variants[0]?.sku || '',
  );
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  const [reviews, setReviews] = useState<ReviewDTO[]>(initialReviews);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const activeVariant = product.variants.find((v) => v.sku === selectedVariantSku);
  const activePrice = activeVariant?.priceCents ?? product.priceCents;
  const activeStock = activeVariant?.stock ?? product.stock;
  const images = product.images.length
    ? product.images
    : [{ url: '/images/alabaster-vessel.png', alt: product.name }];

  async function handleAddToBag() {
    if (!user) {
      notify('Please sign in to add pieces to your bag.', 'info');
      router.push(`/login?next=/products/${product.slug}`);
      return;
    }
    setAdding(true);
    try {
      await apiFetch('/cart/items', {
        method: 'PUT',
        body: JSON.stringify({
          productId: product._id,
          variantSku: selectedVariantSku || undefined,
          quantity,
        }),
      });
      await refreshCart();
      notify(`${product.name} added to your bag.`, 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to add item.', 'error');
    } finally {
      setAdding(false);
    }
  }

  async function handleWishlist() {
    if (!user) {
      router.push(`/login?next=/products/${product.slug}`);
      return;
    }
    try {
      await apiFetch(`/account/wishlist/${product._id}`, { method: 'POST' });
      notify('Saved to your wishlist.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update wishlist.', 'error');
    }
  }

  async function handleReviewSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await apiFetch<{ review: ReviewDTO }>(`/products/${product._id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: reviewRating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      setReviews((prev) => [res.review, ...prev]);
      setReviewTitle('');
      setReviewComment('');
      notify('Thank you for sharing your review.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <Breadcrumbs
        items={[
          { label: 'Shop', href: '/shop' },
          { label: product.name },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-square rounded-3xl border border-[#E5E7EB] bg-[#FAFAF7] overflow-hidden">
            <Image
              src={images[activeImgIdx]?.url || images[0]!.url}
              alt={images[activeImgIdx]?.alt || product.name}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="object-cover"
            />
          </div>
          {images.length > 1 && (
            <div className="flex gap-3">
              {images.map((img, i) => (
                <button
                  key={`${img.url}-${i}`}
                  type="button"
                  onClick={() => setActiveImgIdx(i)}
                  className={`relative h-20 w-20 rounded-xl border overflow-hidden ${
                    activeImgIdx === i ? 'border-[#2563EB]' : 'border-[#E5E7EB]'
                  }`}
                >
                  <Image src={img.url} alt={img.alt} fill className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
              {product.collectionName}
            </p>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl text-[#0F172A]">
              {product.name}
            </h1>
            <div className="mt-3 flex items-center gap-4">
              <span className="text-2xl font-semibold text-[#0F172A]">
                {formatPrice(activePrice)}
              </span>
              {product.compareAtPriceCents && product.compareAtPriceCents > activePrice && (
                <span className="text-sm line-through text-[#94A3B8]">
                  {formatPrice(product.compareAtPriceCents)}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-xs text-[#475569]">
                <Star className="h-4 w-4 fill-[#C9A24B] text-[#C9A24B]" />
                {product.ratingAvg ? product.ratingAvg.toFixed(1) : '5.0'} ({reviews.length})
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#475569]">{product.description}</p>
          {product.craftsmanshipNotes && (
            <p className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] p-4 text-xs text-[#475569]">
              <strong className="text-[#0F172A]">Provenance:</strong> {product.craftsmanshipNotes}
            </p>
          )}

          {product.variants.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#0F172A]">
                Edition / Finish
              </p>
              <div className="flex flex-wrap gap-2.5">
                {product.variants.map((v) => {
                  const active = selectedVariantSku === v.sku;
                  return (
                    <button
                      key={v.sku}
                      type="button"
                      onClick={() => setSelectedVariantSku(v.sku)}
                      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition ${
                        active
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E40AF]'
                          : 'border-[#E5E7EB] bg-white text-[#0F172A] hover:border-[#C9A24B]'
                      }`}
                    >
                      {v.colorHex && (
                        <span
                          className="h-3 w-3 rounded-full border border-[#E5E7EB]"
                          style={{ backgroundColor: v.colorHex }}
                        />
                      )}
                      {v.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <label htmlFor="qty-select" className="text-xs font-medium text-[#0F172A]">
              Quantity
            </label>
            <select
              id="qty-select"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-sm text-[#0F172A]"
            >
              {Array.from({ length: Math.min(10, Math.max(1, activeStock)) }).map((_, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {idx + 1}
                </option>
              ))}
            </select>
            <span className="text-xs text-[#475569]">
              {activeStock > 0 ? `${activeStock} available` : 'Currently unavailable'}
            </span>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              disabled={adding || activeStock === 0}
              onClick={() => void handleAddToBag()}
              className="flex-1 rounded-full bg-[#2563EB] px-8 py-3.5 text-sm font-medium text-white shadow-xs hover:bg-[#1D4ED8] disabled:opacity-50 transition"
            >
              {activeStock === 0 ? 'Sold Out' : adding ? 'Adding...' : 'Add to Shopping Bag'}
            </button>
            <button
              type="button"
              onClick={() => void handleWishlist()}
              aria-label="Save to wishlist"
              className="rounded-full border border-[#E5E7EB] bg-white p-3.5 text-[#0F172A] hover:border-[#C9A24B] hover:text-[#C9A24B] transition"
            >
              <Heart className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#E5E7EB] text-xs text-[#475569]">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-[#06B6D4]" />
              Complimentary courier over $250
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#C9A24B]" />
              Authenticity &amp; insured transit
            </div>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-20 pt-12 border-t border-[#E5E7EB] grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-serif text-2xl text-[#0F172A]">Client Reviews ({reviews.length})</h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-[#475569]">No client reviews yet. Be the first to share yours.</p>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <article
                  key={rev._id}
                  className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">{rev.authorName}</span>
                      {rev.verifiedPurchase && (
                        <span className="rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-medium text-[#065F46]">
                          Verified Collector
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[#475569]">{formatDate(rev.createdAt)}</span>
                  </div>
                  <p className="text-xs font-semibold text-[#C9A24B]">{'★'.repeat(rev.rating)}</p>
                  <h3 className="text-sm font-semibold text-[#0F172A]">{rev.title}</h3>
                  <p className="text-sm text-[#475569]">{rev.comment}</p>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <h3 className="font-serif text-xl text-[#0F172A]">Share Your Impressions</h3>
            {user ? (
              <form onSubmit={handleReviewSubmit} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="review-rating" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Rating
                  </label>
                  <select
                    id="review-rating"
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-sm text-[#0F172A]"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Stars
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="review-title" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Title
                  </label>
                  <input
                    id="review-title"
                    required
                    minLength={2}
                    maxLength={120}
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="review-comment" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Review
                  </label>
                  <textarea
                    id="review-comment"
                    required
                    rows={3}
                    minLength={5}
                    maxLength={1500}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-sm text-[#0F172A]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full rounded-full bg-[#2563EB] py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8] transition"
                >
                  {submittingReview ? 'Submitting...' : 'Publish Review'}
                </button>
              </form>
            ) : (
              <p className="mt-3 text-sm text-[#475569]">
                Please sign in to publish a verified review for this piece.
              </p>
            )}
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-20 pt-12 border-t border-[#E5E7EB]">
          <h2 className="font-serif text-2xl text-[#0F172A] mb-6">Complementary Pieces</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((item) => (
              <ProductCard key={item._id} product={item} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
