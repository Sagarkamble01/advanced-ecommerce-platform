'use client';

import { CheckCircle2, Clock } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatDate, formatPrice } from '@/lib/format';

interface OrderDetail {
  _id: string;
  orderNumber: string;
  status: string;
  totalCents: number;
  createdAt: string;
  paidAt?: string;
  items: Array<{ name: string; quantity: number; unitPriceCents: number }>;
}

export default function OrderConfirmationPage() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiFetch<{ order: OrderDetail }>(`/orders/${params.id}`);
        if (active) setOrder(res.order);
      } catch {
        if (active) setError('Unable to locate this order.');
      }
    }
    void load();
    const timer = setInterval(() => void load(), 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [params.id]);

  if (error) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-sm text-[#991B1B]">{error}</p>
        <Link href="/account/orders" className="mt-4 inline-block text-sm text-[#2563EB] underline">
          Return to Orders
        </Link>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20">
        <div className="h-56 rounded-3xl skeleton-shimmer" />
      </main>
    );
  }

  const isPaid = ['paid', 'processing', 'shipped', 'delivered'].includes(order.status);

  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <div className="rounded-3xl border border-[#E5E7EB] bg-[#FAFAF7] p-8 sm:p-10 text-center space-y-5">
        {isPaid ? (
          <CheckCircle2 className="h-12 w-12 text-[#065F46] mx-auto" />
        ) : (
          <Clock className="h-12 w-12 text-[#C9A24B] mx-auto" />
        )}
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
          Order {order.orderNumber}
        </p>
        <h1 className="font-serif text-3xl text-[#0F172A]">
          {isPaid ? 'Confirmed & Preparing in Atelier' : 'Awaiting Verified Webhook Confirmation'}
        </h1>
        <p className="text-sm text-[#475569]">
          {isPaid
            ? `Payment verified on ${formatDate(order.paidAt || order.createdAt)}. Your insured dispatch is being prepared.`
            : 'Orders are fulfilled exclusively once Stripe cryptographic webhook confirmation arrives.'}
        </p>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 text-left text-sm space-y-2">
          {order.items.map((item, i) => (
            <div key={i} className="flex justify-between">
              <span>
                {item.name} &times; {item.quantity}
              </span>
              <span className="font-medium text-[#0F172A]">
                {formatPrice(item.unitPriceCents * item.quantity)}
              </span>
            </div>
          ))}
          <div className="border-t border-[#E5E7EB] pt-2 flex justify-between font-semibold text-[#0F172A]">
            <span>Total</span>
            <span>{formatPrice(order.totalCents)}</span>
          </div>
        </div>

        <div className="flex justify-center gap-3 pt-2">
          <Link
            href="/account/orders"
            className="rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-medium text-white"
          >
            View Order History
          </Link>
          <Link
            href="/shop"
            className="rounded-full border border-[#E5E7EB] bg-white px-6 py-2.5 text-sm font-medium text-[#0F172A]"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </main>
  );
}
