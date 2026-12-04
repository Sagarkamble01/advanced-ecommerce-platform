'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';

function VerifyContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(
    token ? 'loading' : 'error',
  );
  const [message, setMessage] = useState(
    token ? 'Verifying your email address...' : 'Verification token is missing.',
  );

  useEffect(() => {
    if (!token) return;
    apiFetch<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then((res) => {
        setStatus('success');
        setMessage(res.message);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof ApiError ? err.message : 'Verification failed.');
      });
  }, [token]);

  return (
    <main className="bg-[#FAFAF7] py-20 px-4">
      <div className="mx-auto max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-10 text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
          Email Verification
        </p>
        <h1 className="font-serif text-2xl text-[#0F172A]">
          {status === 'success' ? 'Account Verified' : status === 'error' ? 'Verification Issue' : 'Please Wait'}
        </h1>
        <p className="text-sm text-[#475569]">{message}</p>
        <div className="pt-2">
          <Link
            href="/login"
            className="inline-block rounded-full bg-[#2563EB] px-7 py-2.5 text-sm font-medium text-white"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm">Verifying...</div>}>
      <VerifyContent />
    </Suspense>
  );
}
