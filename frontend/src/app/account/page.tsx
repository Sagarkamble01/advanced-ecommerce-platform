'use client';

import { Heart, LogOut, MapPin, Package, Trash2, User as UserIcon } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch, type ProductDTO } from '@/lib/api';
import { formatPrice } from '@/lib/format';

interface AddressDTO {
  id: string;
  label: string;
  recipientName: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone?: string;
  isDefault: boolean;
}

interface ProfileDTO {
  id: string;
  email: string;
  name: string;
  role: string;
  addresses: AddressDTO[];
}

export default function AccountPage() {
  const { user, logout, refreshUser } = useAuth();
  const { notify } = useToast();
  const router = useRouter();

  const [profile, setProfile] = useState<ProfileDTO | null>(null);
  const [wishlist, setWishlist] = useState<ProductDTO[]>([]);
  const [nameInput, setNameInput] = useState('');

  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipient, setAddrRecipient] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrZip, setAddrZip] = useState('');
  const [addrCountry, setAddrCountry] = useState('US');
  const [addrPhone, setAddrPhone] = useState('');

  const loadAccount = useCallback(async () => {
    try {
      const [pRes, wRes] = await Promise.all([
        apiFetch<{ profile: ProfileDTO }>('/account/profile'),
        apiFetch<{ items: ProductDTO[] }>('/account/wishlist'),
      ]);
      setProfile(pRes.profile);
      setNameInput(pRes.profile.name);
      setAddrRecipient(pRes.profile.name);
      setWishlist(wRes.items);
    } catch {
      // Redirect handled if unauthenticated
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      apiFetch<{ profile: ProfileDTO }>('/account/profile'),
      apiFetch<{ items: ProductDTO[] }>('/account/wishlist'),
    ])
      .then(([pRes, wRes]) => {
        if (!active) return;
        setProfile(pRes.profile);
        setNameInput(pRes.profile.name);
        setAddrRecipient(pRes.profile.name);
        setWishlist(wRes.items);
      })
      .catch(() => {
        // Redirect handled if unauthenticated
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: nameInput }),
      });
      await refreshUser();
      await loadAccount();
      notify('Profile updated.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update profile.', 'error');
    }
  }

  async function addAddress(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/account/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel,
          recipientName: addrRecipient,
          line1: addrLine1,
          city: addrCity,
          state: addrState,
          postalCode: addrZip,
          country: addrCountry,
          phone: addrPhone || undefined,
        }),
      });
      setAddrLine1('');
      setAddrCity('');
      setAddrState('');
      setAddrZip('');
      setAddrPhone('');
      await loadAccount();
      notify('Address saved.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to save address.', 'error');
    }
  }

  async function removeAddress(id: string) {
    await apiFetch(`/account/addresses/${id}`, { method: 'DELETE' });
    await loadAccount();
    notify('Address removed.', 'info');
  }

  async function removeWishlist(productId: string) {
    await apiFetch(`/account/wishlist/${productId}`, { method: 'DELETE' });
    await loadAccount();
    notify('Removed from wishlist.', 'info');
  }

  async function handleLogout() {
    await logout();
    notify('Signed out safely.', 'info');
    router.push('/');
  }

  async function handleDeleteAccount() {
    if (!window.confirm('Permanently delete and anonymize your account? This cannot be undone.')) {
      return;
    }
    await apiFetch('/account', { method: 'DELETE' });
    await refreshUser();
    notify('Account deleted.', 'info');
    router.push('/');
  }

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <Breadcrumbs items={[{ label: 'My Account' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
            Client Profile
          </p>
          <h1 className="mt-1 font-serif text-3xl text-[#0F172A]">
            Welcome, {profile?.name || user?.name || 'Collector'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/account/orders"
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-[#FAFAF7] px-5 py-2 text-xs font-medium text-[#0F172A] hover:border-[#2563EB]"
          >
            <Package className="h-4 w-4 text-[#2563EB]" />
            Order History
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-5 py-2 text-xs font-medium text-[#0F172A] hover:border-[#991B1B]"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Profile */}
        <section className="lg:col-span-5 rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-5">
          <div className="flex items-center gap-2 text-[#0F172A]">
            <UserIcon className="h-5 w-5 text-[#C9A24B]" />
            <h2 className="font-serif text-xl">Personal Details</h2>
          </div>
          <form onSubmit={saveProfile} className="space-y-4">
            <div>
              <label htmlFor="acc-email" className="block text-xs font-medium text-[#0F172A] mb-1">
                Email
              </label>
              <input
                id="acc-email"
                disabled
                value={profile?.email || user?.email || ''}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3.5 py-2 text-sm text-[#475569]"
              />
            </div>
            <div>
              <label htmlFor="acc-name" className="block text-xs font-medium text-[#0F172A] mb-1">
                Full Name
              </label>
              <input
                id="acc-name"
                required
                minLength={2}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#0F172A]"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#2563EB] px-6 py-2.5 text-xs font-medium text-white hover:bg-[#1D4ED8]"
            >
              Save Changes
            </button>
          </form>

          <div className="pt-4 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => void handleDeleteAccount()}
              className="text-xs font-medium text-[#991B1B] hover:underline"
            >
              Delete My Account &amp; Anonymize Data
            </button>
          </div>
        </section>

        {/* Addresses */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-5">
          <div className="flex items-center gap-2 text-[#0F172A]">
            <MapPin className="h-5 w-5 text-[#06B6D4]" />
            <h2 className="font-serif text-xl">Saved Delivery Addresses</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(profile?.addresses ?? []).map((addr) => (
              <div
                key={addr.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] p-4 flex justify-between gap-3"
              >
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-[#0F172A]">{addr.label}</p>
                  <p>{addr.recipientName}</p>
                  <p>{addr.line1}</p>
                  <p>
                    {addr.city}, {addr.state} {addr.postalCode} ({addr.country})
                  </p>
                  {addr.phone && <p className="text-[#475569]">{addr.phone}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void removeAddress(addr.id)}
                  aria-label="Remove address"
                  className="self-start text-[#94A3B8] hover:text-[#991B1B]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={addAddress} className="pt-4 border-t border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              placeholder="Label (e.g. Residence)"
              value={addrLabel}
              onChange={(e) => setAddrLabel(e.target.value)}
              className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-xs text-[#0F172A]"
            />
            <input
              required
              placeholder="Recipient Name"
              value={addrRecipient}
              onChange={(e) => setAddrRecipient(e.target.value)}
              className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-xs text-[#0F172A]"
            />
            <input
              required
              placeholder="Street Address"
              value={addrLine1}
              onChange={(e) => setAddrLine1(e.target.value)}
              className="sm:col-span-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-xs text-[#0F172A]"
            />
            <input
              required
              placeholder="City"
              value={addrCity}
              onChange={(e) => setAddrCity(e.target.value)}
              className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-xs text-[#0F172A]"
            />
            <input
              required
              placeholder="State"
              value={addrState}
              onChange={(e) => setAddrState(e.target.value)}
              className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-xs text-[#0F172A]"
            />
            <input
              required
              placeholder="Postal Code"
              value={addrZip}
              onChange={(e) => setAddrZip(e.target.value)}
              className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-xs text-[#0F172A]"
            />
            <input
              required
              maxLength={2}
              placeholder="Country (US)"
              value={addrCountry}
              onChange={(e) => setAddrCountry(e.target.value.toUpperCase())}
              className="rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-xs text-[#0F172A]"
            />
            <input
              placeholder="Phone (encrypted at rest)"
              value={addrPhone}
              onChange={(e) => setAddrPhone(e.target.value)}
              className="sm:col-span-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-2 text-xs text-[#0F172A]"
            />
            <button
              type="submit"
              className="sm:col-span-2 rounded-full border border-[#E5E7EB] bg-white py-2.5 text-xs font-medium text-[#0F172A] hover:border-[#2563EB]"
            >
              Add Delivery Address
            </button>
          </form>
        </section>
      </div>

      {/* Wishlist */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#0F172A]">
          <Heart className="h-5 w-5 text-[#C9A24B]" />
          <h2 className="font-serif text-xl">Curated Wishlist ({wishlist.length})</h2>
        </div>
        {wishlist.length === 0 ? (
          <p className="text-sm text-[#475569]">
            Save pieces from our collection to revisit them here.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {wishlist.map((item) => (
              <div key={item._id} className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3">
                <div className="relative aspect-square rounded-lg bg-[#FAFAF7] overflow-hidden">
                  <Image
                    src={item.images[0]?.url || '/images/alabaster-vessel.png'}
                    alt={item.name}
                    fill
                    className="object-cover"
                  />
                </div>
                <Link href={`/products/${item.slug}`} className="block font-serif text-base text-[#0F172A]">
                  {item.name}
                </Link>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#0F172A]">
                    {formatPrice(item.priceCents)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void removeWishlist(item._id)}
                    className="text-xs text-[#991B1B] hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
