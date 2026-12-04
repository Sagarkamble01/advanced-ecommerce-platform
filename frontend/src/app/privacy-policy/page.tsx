import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/Breadcrumbs';

export const metadata: Metadata = {
  title: 'Privacy Policy',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <Breadcrumbs items={[{ label: 'Privacy Policy' }]} />
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">Legal</p>
      <h1 className="font-serif text-4xl text-[#0F172A]">Privacy Policy</h1>
      <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-8 space-y-4 text-sm leading-relaxed text-[#475569]">
        <p>
          Maison Lumière collects only the information necessary to authenticate your account,
          deliver your orders, and provide client care. Passwords are hashed using Argon2id and
          sensitive saved contact details are encrypted at rest with AES-256-GCM.
        </p>
        <p>
          Payment card credentials are handled directly by Stripe (PCI DSS Level 1) and are never
          stored or transmitted through our servers.
        </p>
        <p>
          You may request export or immediate self-service deletion and anonymization of your
          account at any time via the My Account dashboard.
        </p>
      </div>
    </main>
  );
}
