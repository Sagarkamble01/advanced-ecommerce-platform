'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch } from '@/lib/api';

function ResetForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { notify } = useToast();

  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      notify(res.message, 'success');
      router.push('/login');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to reset password.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="bg-[#FAFAF7] py-16 px-4">
      <div className="mx-auto max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">Security</p>
        <h1 className="mt-2 font-serif text-3xl text-[#0F172A]">Choose New Password</h1>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reset-pass" className="block text-xs font-medium text-[#0F172A] mb-1">
              New Password
            </label>
            <input
              id="reset-pass"
              type="password"
              required
              minLength={10}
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
            disabled={submitting || !token}
            className="w-full rounded-full bg-[#2563EB] py-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {submitting ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm">Loading...</div>}>
      <ResetForm />
    </Suspense>
  );
}
