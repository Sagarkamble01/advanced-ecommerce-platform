import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <main className="bg-[#FAFAF7] py-24 px-4">
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">404</p>
        <h1 className="mt-3 font-serif text-3xl text-[#0F172A]">Piece Not Found</h1>
        <p className="mt-3 text-sm text-[#475569]">
          The collection or page you requested has moved or is no longer available.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Link
            href="/shop"
            className="rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8] transition"
          >
            Explore Shop
          </Link>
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
