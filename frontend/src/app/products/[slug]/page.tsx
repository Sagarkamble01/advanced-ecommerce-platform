import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetailClient, type ReviewDTO } from '@/components/ProductDetailClient';
import type { ProductDTO } from '@/lib/api';

async function fetchProductDetail(slug: string): Promise<{
  product: ProductDTO;
  reviews: ReviewDTO[];
  related: ProductDTO[];
} | null> {
  try {
    const apiOrigin =
      process.env.BACKEND_INTERNAL_URL || process.env.API_URL || 'http://localhost:4000';
    const res = await fetch(`${apiOrigin}/api/v1/products/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      product: ProductDTO;
      reviews: ReviewDTO[];
      related: ProductDTO[];
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchProductDetail(slug);
  if (!data) return { title: 'Piece Not Found' };
  return {
    title: data.product.name,
    description: data.product.description.slice(0, 155),
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await fetchProductDetail(slug);
  if (!data) notFound();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: data.product.name,
    description: data.product.description,
    sku: data.product.sku,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'USD',
      price: (data.product.priceCents / 100).toFixed(2),
      availability:
        data.product.stock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ProductDetailClient
        product={data.product}
        initialReviews={data.reviews}
        related={data.related}
      />
    </>
  );
}
