'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { apiFetch } from '@/lib/api';
import { formatDate, formatPrice } from '@/lib/format';

interface OrderSummary {
  _id: string;
  orderNumber: string;
  status: string;
  totalCents: number;
  createdAt: string;
  items: Array<{ name: string; quantity: number }>;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ orders: OrderSummary[] }>('/orders')
      .then((res) => setOrders(res.orders))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10">
      <Breadcrumbs items={[{ label: 'Account', href: '/account' }, { label: 'Orders' }]} />
      <h1 className="font-serif text-3xl text-[#0F172A] mb-8">Order History</h1>

      {loading ? (
        <div className="space-y-4">
          <div className="h-24 rounded-2xl skeleton-shimmer" />
          <div className="h-24 rounded-2xl skeleton-shimmer" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-10 text-center space-y-3">
          <p className="font-serif text-xl text-[#0F172A]">No orders recorded yet</p>
          <Link href="/shop" className="inline-block text-sm text-[#2563EB] underline">
            Explore the Collection
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Link
              key={order._id}
              href={`/account/orders/${order._id}`}
              className="block rounded-2xl border border-[#E5E7EB] bg-white p-6 hover:border-[#C9A24B] transition"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A24B]">
                    {order.orderNumber}
                  </p>
                  <p className="mt-1 text-sm font-medium text-[#0F172A]">
                    {order.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">{formatDate(order.createdAt)}</p>
                </div>
                <div className="text-right">
                  <p className="text-base font-semibold text-[#0F172A]">
                    {formatPrice(order.totalCents)}
                  </p>
                  <span className="mt-1 inline-block rounded-full border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-0.5 text-[11px] font-medium uppercase text-[#0F172A]">
                    {order.status.replace('_', ' ')}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
