'use client';

import Link from 'next/link';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="bg-[#FAFAF7] py-24 px-4">
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">500</p>
        <h1 className="mt-3 font-serif text-3xl text-[#0F172A]">Momentary Interruption</h1>
        <p className="mt-3 text-sm text-[#475569]">
          Our atelier encountered an unexpected interruption. Your cart and data remain safe.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8] transition"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="rounded-full border border-[#E5E7EB] bg-white px-6 py-2.5 text-sm font-medium text-[#0F172A] hover:border-[#C9A24B] transition"
          >
            Return Home
          </Link>
        </div>
      </div>
    </main>
  );
}
