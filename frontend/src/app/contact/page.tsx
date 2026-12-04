'use client';

import { Mail, MapPin, Phone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { siteConfig } from '@/config/site';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch } from '@/lib/api';

export default function ContactPage() {
  const { notify } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      notify(res.message, 'success');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to send inquiry.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12">
      <Breadcrumbs items={[{ label: 'Contact' }]} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
            Client Concierge
          </p>
          <h1 className="font-serif text-4xl text-[#0F172A]">Private Assistance</h1>
          <p className="text-sm leading-relaxed text-[#475569]">
            Whether inquiring about bespoke commissioning, corporate gifting, or an active dispatch,
            our concierge responds within one business day.
          </p>
          <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-6 text-sm">
            <div className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-[#C9A24B]" />
              <span>{siteConfig.brand.email}</span>
            </div>
            <div className="flex items-center gap-3">
              <Phone className="h-4 w-4 text-[#C9A24B]" />
              <span>{siteConfig.brand.phone}</span>
            </div>
            <div className="flex items-center gap-3">
              <MapPin className="h-4 w-4 text-[#C9A24B]" />
              <span>{siteConfig.brand.address}</span>
            </div>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="lg:col-span-7 rounded-3xl border border-[#E5E7EB] bg-white p-8 space-y-4 shadow-xs"
        >
          <h2 className="font-serif text-2xl text-[#0F172A]">Send a Note</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="c-name" className="block text-xs font-medium text-[#0F172A] mb-1">
                Name
              </label>
              <input
                id="c-name"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="c-email" className="block text-xs font-medium text-[#0F172A] mb-1">
                Email
              </label>
              <input
                id="c-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="c-subject" className="block text-xs font-medium text-[#0F172A] mb-1">
              Subject
            </label>
            <input
              id="c-subject"
              required
              minLength={2}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label htmlFor="c-message" className="block text-xs font-medium text-[#0F172A] mb-1">
              Message
            </label>
            <textarea
              id="c-message"
              required
              rows={5}
              minLength={10}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-[#2563EB] px-8 py-3 text-sm font-medium text-white hover:bg-[#1D4ED8] transition"
          >
            {submitting ? 'Sending...' : 'Send Inquiry'}
          </button>
        </form>
      </div>
    </main>
  );
}
