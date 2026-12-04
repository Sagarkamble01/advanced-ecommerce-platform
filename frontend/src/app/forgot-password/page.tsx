'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ApiError, apiFetch } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Unable to send reset request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="bg-[#FAFAF7] py-16 px-4">
      <div className="mx-auto max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">Security</p>
        <h1 className="mt-2 font-serif text-3xl text-[#0F172A]">Reset Password</h1>
        <p className="mt-2 text-sm text-[#475569]">
          Enter your email to receive a single-use password reset link.
        </p>

        {message ? (
          <div className="mt-6 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-5 text-sm text-[#1E40AF]">
            {message}
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-xs font-medium text-[#0F172A] mb-1">
                Email Address
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#2563EB] py-3 text-sm font-medium text-white"
            >
              {submitting ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs">
          <Link href="/login" className="text-[#2563EB] hover:underline">
            Back to Sign In
          </Link>
        </p>
      </div>
    </main>
  );
}
