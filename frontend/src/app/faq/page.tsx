import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/Breadcrumbs';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
};

const FAQS = [
  {
    q: 'How is my payment card information protected?',
    a: 'All card entry occurs inside Stripe Payment Element iframes (PCI SAQ-A scope). Card numbers and CVC codes never touch or transit Maison Lumière servers.',
  },
  {
    q: 'When is my order confirmed?',
    a: 'Orders are fulfilled exclusively after Stripe verifies settlement via cryptographically signed webhooks, ensuring zero false confirmations.',
  },
  {
    q: 'Are privilege promo codes available?',
    a: 'New collectors may apply code LUMIERE10 for 10% off, and seasonal invitations include ATELIER15 for 15% off.',
  },
  {
    q: 'How can I delete my account and personal data?',
    a: 'From your Account page, you may trigger immediate self-service account deletion, which anonymizes personal fields and revokes all active sessions.',
  },
];

export default function FaqPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <Breadcrumbs items={[{ label: 'FAQ' }]} />
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">Client Care</p>
        <h1 className="mt-2 font-serif text-4xl text-[#0F172A]">Frequently Asked Questions</h1>
      </div>
      <div className="space-y-4">
        {FAQS.map((item) => (
          <div key={item.q} className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-6">
            <h2 className="font-serif text-xl text-[#0F172A]">{item.q}</h2>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
