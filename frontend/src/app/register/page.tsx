'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch } from '@/lib/api';

export default function RegisterPage() {
  const { notify } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      notify(res.message, 'success');
      setDone(true);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Registration failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="bg-[#FAFAF7] py-16 px-4">
      <div className="mx-auto max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 sm:p-10 shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
          Membership
        </p>
        <h1 className="mt-2 font-serif text-3xl text-[#0F172A]">Create Account</h1>

        {done ? (
          <div className="mt-6 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-5 text-sm text-[#065F46] space-y-3">
            <p className="font-semibold">Verify Your Email</p>
            <p>
              We sent a verification link to <strong>{email}</strong>. Please confirm your address
              before signing in.
            </p>
            <Link href="/login" className="inline-block font-medium text-[#2563EB] underline">
              Proceed to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-medium text-[#0F172A] mb-1">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-[#0F172A] mb-1">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-[#0F172A] mb-1">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
              />
              <p className="mt-1 text-[11px] text-[#475569]">
                Minimum 10 characters with uppercase, lowercase, and a number.
              </p>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#2563EB] py-3 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-[#475569]">
          Already registered?{' '}
          <Link href="/login" className="font-medium text-[#2563EB] hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </main>
  );
}
