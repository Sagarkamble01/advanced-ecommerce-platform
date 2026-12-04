import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/Breadcrumbs';

export const metadata: Metadata = {
  title: 'Shipping & Returns',
};

export default function ShippingReturnsPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <Breadcrumbs items={[{ label: 'Shipping & Returns' }]} />
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">Logistics</p>
      <h1 className="font-serif text-4xl text-[#0F172A]">Shipping &amp; Returns</h1>
      <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-8 space-y-5 text-sm leading-relaxed text-[#475569]">
        <section>
          <h2 className="font-serif text-xl text-[#0F172A] mb-2">Insured Express Courier</h2>
          <p>
            Orders of $250 or more qualify automatically for complimentary insured courier delivery.
            Orders under $250 carry a flat $18 insured transit fee.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-xl text-[#0F172A] mb-2">30-Day Complimentary Returns</h2>
          <p>
            Unopened or unused pieces in original atelier presentation boxes may be returned within
            30 days of delivery. Approved refunds are processed back to your original Stripe payment
            method within 3–5 business days.
          </p>
        </section>
      </div>
    </main>
  );
}
