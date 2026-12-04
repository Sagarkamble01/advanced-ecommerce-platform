'use client';

import { useState, type FormEvent } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';

export function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { notify } = useToast();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/public/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      notify(res.message, 'success');
      setEmail('');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to subscribe right now.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
      <label htmlFor="newsletter-email" className="sr-only">
        Email address
      </label>
      <input
        id="newsletter-email"
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="your.name@example.com"
        className="flex-1 rounded-full border border-[#E5E7EB] bg-white px-5 py-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
      />
      <button
        type="submit"
        disabled={submitting}
        className="rounded-full bg-[#2563EB] px-7 py-3 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition"
      >
        {submitting ? 'Joining...' : 'Join Dispatch'}
      </button>
    </form>
  );
}
