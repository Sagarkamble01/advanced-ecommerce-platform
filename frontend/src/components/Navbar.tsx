'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Menu, ShieldCheck, ShoppingBag, User, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { siteConfig } from '@/config/site';
import { useAuth } from '@/context/AuthContext';

export function Navbar() {
  const pathname = usePathname();
  const { user, cartCount } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
      <div className="bg-[#FAFAF7] border-b border-[#E5E7EB] text-[11px] tracking-[0.16em] uppercase text-[#475569] text-center py-2 px-4">
        Complimentary insured delivery on orders above $250 &middot; Code{' '}
        <span className="text-[#C9A24B] font-semibold">LUMIERE10</span> for 10% welcome privilege
      </div>

      <nav
        aria-label="Primary Navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16"
      >
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="font-serif text-2xl tracking-tight text-[#0F172A] flex items-center gap-2"
          >
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#C9A24B]" />
            {siteConfig.brand.name}
          </Link>

          <ul className="hidden md:flex items-center gap-7">
            {siteConfig.navigation.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`text-sm font-medium transition-colors ${
                      active
                        ? 'text-[#2563EB]'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex items-center gap-3">
          {user?.role === 'admin' && (
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#C9A24B]/40 bg-[#FDF8EC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#C9A24B] transition"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#C9A24B]" />
              Atelier Admin
            </Link>
          )}

          <Link
            href={user ? '/account' : '/login'}
            prefetch={false}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:border-[#2563EB]/40 hover:text-[#2563EB] transition"
          >
            <User className="h-4 w-4" />
            <span className="hidden sm:inline">{user ? user.name.split(' ')[0] : 'Sign In'}</span>
          </Link>

          <Link
            href="/cart"
            aria-label={`Shopping bag with ${cartCount} items`}
            className="relative inline-flex items-center gap-2 rounded-full bg-[#2563EB] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#1D4ED8] transition"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Bag</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white text-[#2563EB] px-1 text-[11px] font-semibold">
              {cartCount}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-white p-2 text-[#0F172A]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="md:hidden border-t border-[#E5E7EB] bg-white overflow-hidden"
          >
            <div className="px-4 py-4 space-y-2">
              {siteConfig.navigation.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#FAFAF7]"
                >
                  {item.label}
                </Link>
              ))}
              {user?.role === 'admin' && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-[#C9A24B] bg-[#FDF8EC]"
                >
                  Atelier Admin
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
