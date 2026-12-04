import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/Breadcrumbs';

export const metadata: Metadata = {
  title: 'About Our Maison',
  description: 'Heritage workshops, material provenance, and unhurried luxury craftsmanship.',
};

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 space-y-14">
      <Breadcrumbs items={[{ label: 'About' }]} />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
            Our Heritage
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#0F172A]">
            Crafted in Light, Built for Permanence
          </h1>
          <p className="text-base leading-relaxed text-[#475569]">
            Maison Lumière collaborates directly with family-owned ateliers in Volterra, Como,
            Grasse, and Paris. Every object is produced in numbered batches using natural stone,
            full-grain calfskin, and pure botanical extracts.
          </p>
          <Link
            href="/shop"
            className="inline-block rounded-full bg-[#2563EB] px-7 py-3 text-sm font-medium text-white hover:bg-[#1D4ED8] transition"
          >
            Discover the Catalogue
          </Link>
        </div>
        <div className="lg:col-span-6">
          <div className="relative aspect-[4/3] rounded-3xl border border-[#E5E7EB] bg-[#FAFAF7] overflow-hidden">
            <Image
              src="/images/hero-atelier.png"
              alt="Maison Lumière Workshop"
              fill
              className="object-cover"
            />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            title: 'Traceable Stone & Timber',
            desc: 'Each alabaster and travertine object is accompanied by quarry origin and artisan initials.',
          },
          {
            title: 'Zero Compromise Security',
            desc: 'Our digital boutique operates on strict server-side verification and PCI SAQ-A payment isolation.',
          },
          {
            title: 'Lifetime Care',
            desc: 'Clients receive complimentary conditioning guides and restoration concierge access.',
          },
        ].map((item) => (
          <div key={item.title} className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-7">
            <h2 className="font-serif text-xl text-[#0F172A]">{item.title}</h2>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
