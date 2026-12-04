'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch } from '@/lib/api';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();
  const { notify } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const rawNext = searchParams.get('next') || '/account';
  // Prevent open redirect: allow strictly relative paths starting with single '/'
  const nextPath = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/account';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await refreshUser();
      notify('Welcome back to Maison Lumière.', 'success');
      router.push(nextPath);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to sign in.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="bg-[#FAFAF7] py-16 px-4">
      <div className="mx-auto max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 sm:p-10 shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
          Client Atelier
        </p>
        <h1 className="mt-2 font-serif text-3xl text-[#0F172A]">Sign In</h1>
        <p className="mt-2 text-sm text-[#475569]">
          Access your orders, saved addresses, and curated wishlist.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-[#0F172A] mb-1">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="login-password" className="text-xs font-medium text-[#0F172A]">
                Password
              </label>
              <Link href="/forgot-password" className="text-xs text-[#2563EB] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[#2563EB] py-3 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#475569]">
          New to Maison Lumière?{' '}
          <Link href="/register" className="font-medium text-[#2563EB] hover:underline">
            Create an Account
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
