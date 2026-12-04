import Link from 'next/link';
import { siteConfig } from '@/config/site';

export function Footer() {
  return (
    <footer className="border-t border-[#E5E7EB] bg-[#FAFAF7] text-[#475569]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <Link href="/" className="font-serif text-2xl text-[#0F172A] inline-flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#C9A24B]" />
              {siteConfig.brand.name}
            </Link>
            <p className="text-sm leading-relaxed text-[#475569]">{siteConfig.brand.description}</p>
            <p className="text-xs text-[#475569]">{siteConfig.brand.address}</p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0F172A] mb-4">
              Collections
            </h3>
            <ul className="space-y-2.5 text-sm">
              {siteConfig.footer.shop.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-[#2563EB] transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0F172A] mb-4">
              Client Care
            </h3>
            <ul className="space-y-2.5 text-sm">
              {siteConfig.footer.clientCare.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    prefetch={link.href.startsWith('/account') ? false : undefined}
                    className="hover:text-[#2563EB] transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0F172A] mb-4">
              Maison &amp; Policies
            </h3>
            <ul className="space-y-2.5 text-sm">
              {siteConfig.footer.legal.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-[#2563EB] transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0F172A] mb-2">
                Follow
              </p>
              <div className="flex flex-wrap gap-3 text-xs">
                {siteConfig.footer.social.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[#0F172A] hover:border-[#C9A24B] hover:text-[#C9A24B] transition"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#475569]">
          <p>&copy; {new Date().getFullYear()} {siteConfig.brand.name}. All rights reserved.</p>
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1">
              PCI SAQ-A Encrypted Checkout
            </span>
            <span className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1">
              Insured Global Courier
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
