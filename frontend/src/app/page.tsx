import { Award, Globe, Lock, Sparkles } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { NewsletterForm } from '@/components/NewsletterForm';
import { ProductCard } from '@/components/ProductCard';
import type { ProductDTO } from '@/lib/api';

export const revalidate = 60;

async function fetchFeaturedProducts(): Promise<ProductDTO[]> {
  try {
    const apiOrigin = process.env.API_URL || 'http://localhost:4000';
    const res = await fetch(`${apiOrigin}/api/v1/products?featured=true&limit=4`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: ProductDTO[] };
    return data.items ?? [];
  } catch {
    return [];
  }
}

const COLLECTIONS = [
  {
    title: 'Atelier Ivory',
    subtitle: 'Hand-carved alabaster, honed travertine, and Como silk.',
    href: '/shop?category=home-objects',
    image: '/images/alabaster-vessel.png',
  },
  {
    title: 'Parisian Archive',
    subtitle: 'Full-grain French calfskin totes and structured silhouettes.',
    href: '/shop?category=leather-goods',
    image: '/images/atelier-tote.png',
  },
  {
    title: 'Solaire Signature',
    subtitle: 'Grasse extrait fragrances and luminous architectural brass.',
    href: '/shop?category=fragrance',
    image: '/images/ambre-parfum.png',
  },
];

const TESTIMONIALS = [
  {
    quote:
      'The Volterra alabaster vessel radiates warmth in morning light. Packaging and insured courier arrival felt truly bespoke.',
    author: 'Camille Laurent',
    location: 'Paris',
  },
  {
    quote:
      'Weightless Como cashmere and effortless checkout. Easily one of the finest curated home ateliers online.',
    author: 'Henrik Lindqvist',
    location: 'Stockholm',
  },
  {
    quote:
      'Every detail—from the handwritten provenance note to the satin calfskin finish—reflects unhurried craftsmanship.',
    author: 'Elena Vance',
    location: 'New York',
  },
];

export default async function HomePage() {
  const featuredProducts = await fetchFeaturedProducts();

  return (
    <main className="bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#FAFAF7] border-b border-[#E5E7EB]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#C9A24B]/40 bg-white px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
              <Sparkles className="h-3.5 w-3.5" />
              Winter / Spring Atelier 2026
            </span>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl leading-[1.08] tracking-tight text-[#0F172A]">
              Luminous Objects for Quiet Luxury Living
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-[#475569] max-w-xl">
              Discover small-batch Italian alabaster, French box calfskin, and Grasse extraits—crafted
              for radiant interiors and lifelong provenance.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/shop"
                className="rounded-full bg-[#2563EB] px-8 py-3.5 text-sm font-medium text-white shadow-sm hover:bg-[#1D4ED8] transition"
              >
                Explore the Collection
              </Link>
              <Link
                href="/about"
                className="rounded-full border border-[#E5E7EB] bg-white px-7 py-3.5 text-sm font-medium text-[#0F172A] hover:border-[#C9A24B] transition"
              >
                Our Craftsmanship
              </Link>
            </div>
            <div className="pt-4 flex flex-wrap items-center gap-6 text-xs text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#06B6D4]" />
                Authenticated Provenance
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#C9A24B]" />
                30-Day Complimentary Returns
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] rounded-3xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
              <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[#FAFAF7]">
                <Image
                  src="/images/hero-atelier.png"
                  alt="Maison Lumière Curated Luxury Atelier"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
              <div className="hidden sm:block absolute -bottom-5 left-8 rounded-2xl border border-[#E5E7EB] bg-white px-5 py-3.5 shadow-sm">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#C9A24B] font-semibold">
                  Featured Edition
                </p>
                <p className="font-serif text-base text-[#0F172A]">Volterra Alabaster &amp; Silk</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Collections */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
              Curated Houses
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl text-[#0F172A]">
              Signature Collections
            </h2>
          </div>
          <Link
            href="/shop"
            className="text-sm font-medium text-[#2563EB] hover:underline underline-offset-4"
          >
            View All Pieces &rarr;
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {COLLECTIONS.map((col) => (
            <Link
              key={col.title}
              href={col.href}
              className="group rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] overflow-hidden hover:border-[#C9A24B]/60 transition"
            >
              <div className="relative aspect-[4/3] bg-white overflow-hidden">
                <Image
                  src={col.image}
                  alt={col.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-6">
                <h3 className="font-serif text-2xl text-[#0F172A] group-hover:text-[#2563EB] transition-colors">
                  {col.title}
                </h3>
                <p className="mt-2 text-sm text-[#475569] leading-relaxed">{col.subtitle}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Pieces */}
      {featuredProducts.length > 0 && (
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
              {featuredProducts.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Trust Badges */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: Lock,
              title: 'Encrypted Stripe Checkout',
              desc: 'PCI SAQ-A architecture ensures card credentials never touch our servers.',
            },
            {
              icon: Globe,
              title: 'Insured Express Courier',
              desc: 'Complimentary climate-controlled delivery on orders over $250.',
            },
            {
              icon: Award,
              title: 'Artisanal Provenance',
              desc: 'Numbered certificates accompanying every alabaster, leather, and silk piece.',
            },
            {
              icon: Sparkles,
              title: 'Dedicated Concierge',
              desc: 'Personalized gifting, monogramming, and 30-day complimentary returns.',
            },
          ].map((badge) => (
            <div
              key={badge.title}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-3"
            >
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FAFAF7] border border-[#E5E7EB] text-[#C9A24B]">
                <badge.icon className="h-5 w-5" />
              </div>
              <h3 className="font-serif text-lg text-[#0F172A]">{badge.title}</h3>
              <p className="text-sm text-[#475569] leading-relaxed">{badge.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-[#FAFAF7] border-y border-[#E5E7EB] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
              Client Perspectives
            </p>
            <h2 className="mt-2 font-serif text-3xl text-[#0F172A]">Trusted Around the World</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <blockquote
                key={t.author}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-7 flex flex-col justify-between gap-5 shadow-xs"
              >
                <p className="text-sm leading-relaxed text-[#475569]">&ldquo;{t.quote}&rdquo;</p>
                <footer className="text-xs font-medium text-[#0F172A]">
                  {t.author} &middot; <span className="text-[#C9A24B]">{t.location}</span>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* Newsletter */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20">
        <div className="rounded-3xl border border-[#E5E7EB] bg-[#FAFAF7] p-8 sm:p-14 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
            Private Dispatch
          </p>
          <h2 className="mt-2 font-serif text-3xl sm:text-4xl text-[#0F172A]">
            Receive Early Atelier Releases
          </h2>
          <p className="mt-3 text-sm text-[#475569] max-w-lg mx-auto">
            Occasional notes on numbered editions, private salon previews, and seasonal craftsmanship.
          </p>
          <NewsletterForm />
        </div>
      </section>
    </main>
  );
}
