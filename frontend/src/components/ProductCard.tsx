'use client';

import { motion } from 'framer-motion';
import { Star } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ProductDTO } from '@/lib/api';
import { formatPrice } from '@/lib/format';

export function ProductCard({ product }: { product: ProductDTO }) {
  const imageUrl = product.images[0]?.url || '/images/alabaster-vessel.png';
  const imageAlt = product.images[0]?.alt || product.name;

  return (
    <motion.article
      whileHover={{ y: -4 }}
      transition={{ duration: 0.22 }}
      className="group rounded-2xl border border-[#E5E7EB] bg-white overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col"
    >
      <Link
        href={`/products/${product.slug}`}
        className="relative aspect-square bg-[#FAFAF7] overflow-hidden block"
      >
        <Image
          src={imageUrl}
          alt={imageAlt}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {product.featured && (
          <span className="absolute top-3 left-3 rounded-full border border-[#C9A24B]/40 bg-white/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#C9A24B]">
            Featured
          </span>
        )}
        {product.stock === 0 && (
          <span className="absolute top-3 right-3 rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#991B1B]">
            Sold Out
          </span>
        )}
      </Link>

      <div className="p-5 flex flex-col flex-1 justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.15em] text-[#C9A24B] font-medium">
            {product.collectionName}
          </p>
          <Link href={`/products/${product.slug}`}>
            <h3 className="mt-1 font-serif text-lg text-[#0F172A] group-hover:text-[#2563EB] transition-colors line-clamp-1">
              {product.name}
            </h3>
          </Link>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]/70">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-semibold text-[#0F172A]">
              {formatPrice(product.priceCents)}
            </span>
            {product.compareAtPriceCents && product.compareAtPriceCents > product.priceCents && (
              <span className="text-xs line-through text-[#94A3B8]">
                {formatPrice(product.compareAtPriceCents)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 text-xs text-[#475569]">
            <Star className="h-3.5 w-3.5 fill-[#C9A24B] text-[#C9A24B]" />
            <span>{product.ratingAvg ? product.ratingAvg.toFixed(1) : '5.0'}</span>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
