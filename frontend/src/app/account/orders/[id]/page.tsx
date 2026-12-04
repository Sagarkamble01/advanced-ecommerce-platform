'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { apiFetch } from '@/lib/api';
import { formatDate, formatPrice } from '@/lib/format';

interface OrderDetail {
  _id: string;
  orderNumber: string;
  status: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
  shippingAddress: {
    recipientName: string;
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  items: Array<{ name: string; sku: string; quantity: number; unitPriceCents: number }>;
}

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<OrderDetail | null>(null);

  useEffect(() => {
    apiFetch<{ order: OrderDetail }>(`/orders/${params.id}`)
      .then((res) => setOrder(res.order))
      .catch(() => setOrder(null));
  }, [params.id]);

  if (!order) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-48 rounded-2xl skeleton-shimmer" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Account', href: '/account' },
          { label: 'Orders', href: '/account/orders' },
          { label: order.orderNumber },
        ]}
      />

      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap justify-between gap-4 border-b border-[#E5E7EB] pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
              {order.orderNumber}
            </p>
            <h1 className="mt-1 font-serif text-2xl text-[#0F172A]">Order Receipt</h1>
            <p className="text-xs text-[#475569]">Placed on {formatDate(order.createdAt)}</p>
          </div>
          <span className="self-start rounded-full border border-[#E5E7EB] bg-[#FAFAF7] px-4 py-1 text-xs font-semibold uppercase text-[#0F172A]">
            {order.status.replace('_', ' ')}
          </span>
        </div>

        <div className="space-y-3 text-sm">
          {order.items.map((item) => (
            <div key={item.sku} className="flex justify-between">
              <span>
                {item.name} ({item.sku}) &times; {item.quantity}
              </span>
              <span className="font-medium text-[#0F172A]">
                {formatPrice(item.unitPriceCents * item.quantity)}
              </span>
            </div>
          ))}
        </div>

        <div className="border-t border-[#E5E7EB] pt-4 text-sm space-y-1.5">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatPrice(order.subtotalCents)}</span>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-[#065F46]">
              <span>Privilege Discount</span>
              <span>-{formatPrice(order.discountCents)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Shipping</span>
            <span>{order.shippingCents === 0 ? 'Complimentary' : formatPrice(order.shippingCents)}</span>
          </div>
          <div className="flex justify-between">
            <span>Tax</span>
            <span>{formatPrice(order.taxCents)}</span>
          </div>
          <div className="flex justify-between font-semibold text-base text-[#0F172A] pt-2 border-t border-[#E5E7EB]">
            <span>Total</span>
            <span>{formatPrice(order.totalCents)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] p-4 text-xs space-y-1">
          <p className="font-semibold text-[#0F172A]">Shipping Destination</p>
          <p>{order.shippingAddress.recipientName}</p>
          <p>{order.shippingAddress.line1}</p>
          <p>
            {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
            {order.shippingAddress.postalCode} ({order.shippingAddress.country})
          </p>
        </div>
      </div>
    </main>
  );
}
