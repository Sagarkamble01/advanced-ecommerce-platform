import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/Breadcrumbs';

export const metadata: Metadata = {
  title: 'Terms of Service',
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <Breadcrumbs items={[{ label: 'Terms of Service' }]} />
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">Legal</p>
      <h1 className="font-serif text-4xl text-[#0F172A]">Terms of Service</h1>
      <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-8 space-y-4 text-sm leading-relaxed text-[#475569]">
        <p>
          All product pricing, privilege discounts, tax calculations, and inventory availability
          are verified server-side at checkout initiation. Orders are confirmed only upon verified
          payment settlement from our payment processor.
        </p>
        <p>
          Limited-edition stone and leather objects exhibit subtle natural variations that attest to
          their authentic artisanal provenance.
        </p>
      </div>
    </main>
  );
}
