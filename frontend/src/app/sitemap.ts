import type { MetadataRoute } from 'next';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const staticPaths = [
    '',
    '/shop',
    '/about',
    '/contact',
    '/faq',
    '/shipping-returns',
    '/privacy-policy',
    '/terms',
  ];

  const entries: MetadataRoute.Sitemap = staticPaths.map((p) => ({
    url: `${baseUrl}${p}`,
    lastModified: new Date(),
    changeFrequency: p === '' || p === '/shop' ? 'daily' : 'monthly',
    priority: p === '' ? 1 : p === '/shop' ? 0.9 : 0.6,
  }));

  try {
    const apiOrigin =
      process.env.BACKEND_INTERNAL_URL || process.env.API_URL || 'http://localhost:4000';
    const res = await fetch(`${apiOrigin}/api/v1/products?limit=48`, {
      next: { revalidate: 300 },
    });
    if (res.ok) {
      const data = (await res.json()) as { items?: Array<{ slug: string }> };
      for (const item of data.items || []) {
        entries.push({
          url: `${baseUrl}/products/${item.slug}`,
          lastModified: new Date(),
          changeFrequency: 'weekly',
          priority: 0.8,
        });
      }
    }
  } catch {
    // Graceful fallback during offline static build
  }

  return entries;
}
