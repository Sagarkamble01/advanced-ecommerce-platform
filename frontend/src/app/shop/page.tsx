'use client';

import { Search, SlidersHorizontal } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { ProductCard } from '@/components/ProductCard';
import { ProductCardSkeleton } from '@/components/Skeletons';
import { apiFetch, type ProductDTO } from '@/lib/api';

const CATEGORIES = [
  { value: '', label: 'All Categories' },
  { value: 'home-objects', label: 'Home & Objects' },
  { value: 'leather-goods', label: 'Leather Goods' },
  { value: 'fragrance', label: 'Fragrance' },
];

function ShopContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [featured, setFeatured] = useState(searchParams.get('featured') === 'true');
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);

  const [items, setItems] = useState<ProductDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadProducts = useCallback(
    async (cursor?: string) => {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (featured) params.set('featured', 'true');
      if (sort) params.set('sort', sort);
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (cursor) params.set('cursor', cursor);
      params.set('limit', '12');

      if (!cursor) setLoading(true);
      else setLoadingMore(true);

      try {
        const res = await apiFetch<{ items: ProductDTO[]; nextCursor: string | null }>(
          `/products?${params.toString()}`,
        );
        setItems((prev) => (cursor ? [...prev, ...res.items] : res.items));
        setNextCursor(res.nextCursor);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [category, featured, sort, debouncedSearch],
  );

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (featured) params.set('featured', 'true');
    if (sort) params.set('sort', sort);
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    params.set('limit', '12');

    apiFetch<{ items: ProductDTO[]; nextCursor: string | null }>(`/products?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setNextCursor(res.nextCursor);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [category, featured, sort, debouncedSearch]);

  function updateCategory(val: string) {
    setCategory(val);
    const params = new URLSearchParams();
    if (val) params.set('category', val);
    if (featured) params.set('featured', 'true');
    router.replace(params.toString() ? `/shop?${params.toString()}` : '/shop', { scroll: false });
  }

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <Breadcrumbs items={[{ label: 'Shop' }]} />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E5E7EB]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
            Maison Catalogue
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl text-[#0F172A]">
            Curated Objects &amp; Editions
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search objects..."
              aria-label="Search products"
              className="w-56 sm:w-64 rounded-full border border-[#E5E7EB] bg-[#FAFAF7] pl-10 pr-4 py-2 text-sm text-[#0F172A]"
            />
          </div>

          <label className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] cursor-pointer">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="accent-[#2563EB]"
            />
            Featured Only
          </label>

          <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#475569]" />
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#0F172A] focus:outline-none"
            >
              <option value="newest">Newest Arrivals</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
            </select>
          </div>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2 py-6">
        {CATEGORIES.map((cat) => {
          const active = category === cat.value;
          return (
            <button
              key={cat.value || 'all'}
              type="button"
              onClick={() => updateCategory(cat.value)}
              className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                active
                  ? 'bg-[#2563EB] text-white'
                  : 'border border-[#E5E7EB] bg-[#FAFAF7] text-[#475569] hover:border-[#C9A24B] hover:text-[#0F172A]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-12 text-center">
          <h2 className="font-serif text-2xl text-[#0F172A]">No matching pieces found</h2>
          <p className="mt-2 text-sm text-[#475569]">
            Adjust your category or search query to explore the full collection.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFeatured(false);
              updateCategory('');
            }}
            className="mt-6 rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-medium text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {items.map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>

          {nextCursor && (
            <div className="mt-12 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadProducts(nextCursor)}
                className="rounded-full border border-[#E5E7EB] bg-white px-8 py-3 text-sm font-medium text-[#0F172A] hover:border-[#2563EB] transition"
              >
                {loadingMore ? 'Loading...' : 'Load More Pieces'}
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      }
    >
      <ShopContent />
    </Suspense>
  );
}
