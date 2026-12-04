'use client';

import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch } from '@/lib/api';
import { formatPrice } from '@/lib/format';

const stripeKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';
const stripePromise =
  stripeKey && !stripeKey.includes('replace') ? loadStripe(stripeKey) : null;

function StripePaymentForm({
  orderId,
  totalCents,
}: {
  orderId: string;
  totalCents: number;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const { notify } = useToast();
  const [paying, setPaying] = useState(false);

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setPaying(true);
    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/order-confirmation/${orderId}`,
      },
    });
    if (error) {
      notify(error.message || 'Payment could not be completed.', 'error');
      setPaying(false);
    }
  }

  return (
    <form onSubmit={handleConfirm} className="space-y-5">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <PaymentElement />
      </div>
      <button
        type="submit"
        disabled={!stripe || paying}
        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#2563EB] py-3.5 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition"
      >
        <Lock className="h-4 w-4" />
        {paying ? 'Authorizing...' : `Pay ${formatPrice(totalCents)} Securely`}
      </button>
    </form>
  );
}

export default function CheckoutPage() {
  const { cart, user } = useAuth();
  const { notify } = useToast();
  const router = useRouter();

  const [recipientName, setRecipientName] = useState(user?.name || '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('US');

  const [creatingIntent, setCreatingIntent] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [serverTotal, setServerTotal] = useState<number>(cart?.totalCents ?? 0);

  const idempotencyKeyRef = useRef<string | null>(null);

  async function createOrderAndIntent(e: FormEvent) {
    e.preventDefault();
    setCreatingIntent(true);
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `idem-${Date.now()}`;
    }
    try {
      const res = await apiFetch<{
        orderId: string;
        orderNumber: string;
        clientSecret: string | null;
        totals: { totalCents: number };
      }>('/checkout/payment-intent', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKeyRef.current },
        body: JSON.stringify({
          promoCode: cart?.promoCode,
          shippingAddress: { recipientName, line1, line2: line2 || undefined, city, state, postalCode, country },
        }),
      });
      setOrderId(res.orderId);
      setClientSecret(res.clientSecret);
      setServerTotal(res.totals.totalCents);
      notify(`Order ${res.orderNumber} reserved. Complete payment below.`, 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to initiate checkout.', 'error');
    } finally {
      setCreatingIntent(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
      <Breadcrumbs items={[{ label: 'Bag', href: '/cart' }, { label: 'Checkout' }]} />
      <h1 className="font-serif text-3xl sm:text-4xl text-[#0F172A] mb-8">Secure Checkout</h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-6">
          {!clientSecret ? (
            <form
              onSubmit={createOrderAndIntent}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 space-y-4"
            >
              <h2 className="font-serif text-2xl text-[#0F172A]">Delivery Address</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="ship-name" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Recipient Full Name
                  </label>
                  <input
                    id="ship-name"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ship-line1" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Street Address
                  </label>
                  <input
                    id="ship-line1"
                    required
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ship-line2" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Suite / Apartment (Optional)
                  </label>
                  <input
                    id="ship-line2"
                    value={line2}
                    onChange={(e) => setLine2(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="ship-city" className="block text-xs font-medium text-[#0F172A] mb-1">
                    City
                  </label>
                  <input
                    id="ship-city"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="ship-state" className="block text-xs font-medium text-[#0F172A] mb-1">
                    State / Region
                  </label>
                  <input
                    id="ship-state"
                    required
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="ship-zip" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Postal Code
                  </label>
                  <input
                    id="ship-zip"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="ship-country" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Country (ISO-2)
                  </label>
                  <input
                    id="ship-country"
                    required
                    maxLength={2}
                    value={country}
                    onChange={(e) => setCountry(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2.5 text-sm text-[#0F172A]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={creatingIntent || !cart?.items.length}
                className="mt-2 w-full rounded-full bg-[#2563EB] py-3.5 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50 transition"
              >
                {creatingIntent ? 'Calculating Server Totals...' : 'Continue to Payment'}
              </button>
            </form>
          ) : stripePromise && orderId ? (
            <Elements
              stripe={stripePromise}
              options={{
                clientSecret,
                appearance: {
                  theme: 'stripe',
                  variables: {
                    colorPrimary: '#2563EB',
                    colorBackground: '#FFFFFF',
                    colorText: '#0F172A',
                    colorDanger: '#DC2626',
                    borderRadius: '12px',
                  },
                },
              }}
            >
              <StripePaymentForm orderId={orderId} totalCents={serverTotal} />
            </Elements>
          ) : (
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-6 text-sm text-[#92400E] space-y-3">
              <p className="font-semibold">Stripe Test Publishable Key Required</p>
              <p>
                Configure <code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> and{' '}
                <code>STRIPE_SECRET_KEY</code> in your environment to render the interactive Stripe
                Payment Element.
              </p>
              {orderId && (
                <button
                  type="button"
                  onClick={() => router.push(`/order-confirmation/${orderId}`)}
                  className="rounded-full bg-[#2563EB] px-5 py-2 text-xs font-medium text-white"
                >
                  View Pending Order Status
                </button>
              )}
            </div>
          )}
        </div>

        <aside className="lg:col-span-5">
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-6 space-y-4">
            <h2 className="font-serif text-xl text-[#0F172A]">Server-Verified Summary</h2>
            <ul className="divide-y divide-[#E5E7EB] text-sm">
              {(cart?.items ?? []).map((item) => (
                <li key={`${item.productId}-${item.sku}`} className="py-3 flex justify-between gap-4">
                  <span>
                    {item.name} &times; {item.quantity}
                  </span>
                  <span className="font-medium text-[#0F172A]">
                    {formatPrice(item.lineTotalCents)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-t border-[#E5E7EB] pt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatPrice(cart?.subtotalCents ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span>Shipping</span>
                <span>
                  {(cart?.shippingCents ?? 0) === 0
                    ? 'Complimentary'
                    : formatPrice(cart?.shippingCents ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Tax</span>
                <span>{formatPrice(cart?.taxCents ?? 0)}</span>
              </div>
              <div className="flex justify-between font-semibold text-base text-[#0F172A] pt-2 border-t border-[#E5E7EB]">
                <span>Total</span>
                <span>{formatPrice(serverTotal || (cart?.totalCents ?? 0))}</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
