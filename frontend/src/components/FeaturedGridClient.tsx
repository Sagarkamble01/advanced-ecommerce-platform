'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProductCard } from '@/components/ProductCard';
import { apiFetch, type ProductDTO } from '@/lib/api';

export function FeaturedGridClient({ initialProducts }: { initialProducts: ProductDTO[] }) {
  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);

  useEffect(() => {
    if (products.length > 0) return;
    let active = true;
    apiFetch<{ items: ProductDTO[] }>('/products?featured=true&limit=4')
      .then((res) => {
        if (active && res.items.length > 0) {
          setProducts(res.items);
        }
      })
      .catch(() => {
        // Keep empty gracefully if API unavailable
      });
    return () => {
      active = false;
    };
  }, [products.length]);

  if (products.length === 0) return null;

  return (
    <section className="bg-[#FAFAF7] border-y border-[#E5E7EB] py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#06B6D4]">
              Atelier Highlights
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl text-[#0F172A]">
              Most Coveted Pieces
            </h2>
          </div>
          <Link
            href="/shop?featured=true"
            className="text-sm font-medium text-[#2563EB] hover:underline underline-offset-4"
          >
            Shop Featured &rarr;
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {products.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}
