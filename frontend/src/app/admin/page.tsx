'use client';

import { BarChart3, Package, Plus, ShieldAlert, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiFetch, type ProductDTO } from '@/lib/api';
import { formatDate, formatPrice } from '@/lib/format';

interface AnalyticsDTO {
  totalRevenueCents: number;
  paidOrders: number;
  totalOrders: number;
  customerCount: number;
  lowStockProducts: Array<{ _id: string; name: string; sku: string; stock: number }>;
}

interface AdminOrderDTO {
  _id: string;
  orderNumber: string;
  totalCents: number;
  status: string;
  createdAt: string;
}

interface AdminUserDTO {
  _id: string;
  email: string;
  name: string;
  role: string;
  emailVerified: boolean;
}

interface AuditLogDTO {
  _id: string;
  action: string;
  actorRole: string;
  resourceType: string;
  status: string;
  createdAt: string;
}

export default function AdminDashboardPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'customers' | 'audit'>(
    'overview',
  );
  const [analytics, setAnalytics] = useState<AnalyticsDTO | null>(null);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [orders, setOrders] = useState<AdminOrderDTO[]>([]);
  const [users, setUsers] = useState<AdminUserDTO[]>([]);
  const [logs, setLogs] = useState<AuditLogDTO[]>([]);

  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newPriceDollars, setNewPriceDollars] = useState('250');
  const [newStock, setNewStock] = useState('10');
  const [newCategory, setNewCategory] = useState('home-objects');
  const [newCollection, setNewCollection] = useState('Atelier Ivory');
  const [newDesc, setNewDesc] = useState('');
  const [uploadedImageUrl, setUploadedImageUrl] = useState('/images/alabaster-vessel.png');

  const loadAll = useCallback(async () => {
    try {
      const [a, p, o, u, l] = await Promise.all([
        apiFetch<{ analytics: AnalyticsDTO }>('/admin/analytics'),
        apiFetch<{ items: ProductDTO[] }>('/products?limit=48'),
        apiFetch<{ orders: AdminOrderDTO[] }>('/admin/orders'),
        apiFetch<{ users: AdminUserDTO[] }>('/admin/users'),
        apiFetch<{ logs: AuditLogDTO[] }>('/admin/audit-logs'),
      ]);
      setAnalytics(a.analytics);
      setProducts(p.items);
      setOrders(o.orders);
      setUsers(u.users);
      setLogs(l.logs);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Admin access required.', 'error');
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ analytics: AnalyticsDTO }>('/admin/analytics'),
      apiFetch<{ items: ProductDTO[] }>('/products?limit=48'),
      apiFetch<{ orders: AdminOrderDTO[] }>('/admin/orders'),
      apiFetch<{ users: AdminUserDTO[] }>('/admin/users'),
      apiFetch<{ logs: AuditLogDTO[] }>('/admin/audit-logs'),
    ])
      .then(([a, p, o, u, l]) => {
        if (!active) return;
        setAnalytics(a.analytics);
        setProducts(p.items);
        setOrders(o.orders);
        setUsers(u.users);
        setLogs(l.logs);
      })
      .catch((err) => {
        if (active) {
          notify(err instanceof ApiError ? err.message : 'Admin access required.', 'error');
        }
      });
    return () => {
      active = false;
    };
  }, [notify]);

  async function handleImageUpload(file: File) {
    const fd = new FormData();
    fd.append('image', file);
    try {
      const res = await apiFetch<{ url: string }>('/products/upload-image', {
        method: 'POST',
        body: fd,
      });
      setUploadedImageUrl(res.url);
      notify('Image validated & uploaded securely.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Upload rejected.', 'error');
    }
  }

  async function createProduct(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/products', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          slug: newSlug,
          sku: newSku,
          description: newDesc,
          priceCents: Math.round(Number(newPriceDollars) * 100),
          stock: Number(newStock),
          category: newCategory,
          collectionName: newCollection,
          images: [{ url: uploadedImageUrl, alt: newName }],
        }),
      });
      setNewName('');
      setNewSlug('');
      setNewSku('');
      setNewDesc('');
      await loadAll();
      notify('Product published to catalog.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to create product.', 'error');
    }
  }

  async function updateOrderStatus(orderId: string, status: string) {
    try {
      await apiFetch(`/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
      notify('Order status updated.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Update failed.', 'error');
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <Breadcrumbs items={[{ label: 'Atelier Admin' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C9A24B]">
            RBAC Protected Console
          </p>
          <h1 className="mt-1 font-serif text-3xl text-[#0F172A]">Atelier Management</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['overview', 'products', 'orders', 'customers', 'audit'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full px-4 py-2 text-xs font-medium capitalize transition ${
                tab === t
                  ? 'bg-[#2563EB] text-white'
                  : 'border border-[#E5E7EB] bg-[#FAFAF7] text-[#0F172A]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                label: 'Verified Revenue',
                value: formatPrice(analytics?.totalRevenueCents ?? 0),
                icon: BarChart3,
              },
              { label: 'Paid Orders', value: String(analytics?.paidOrders ?? 0), icon: Package },
              { label: 'Total Orders', value: String(analytics?.totalOrders ?? 0), icon: Package },
              { label: 'Active Collectors', value: String(analytics?.customerCount ?? 0), icon: Users },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[#475569]">{card.label}</p>
                  <card.icon className="h-4 w-4 text-[#C9A24B]" />
                </div>
                <p className="mt-3 font-serif text-3xl text-[#0F172A]">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-6">
            <h2 className="font-serif text-xl text-[#0F172A] mb-3">Low Stock Watchlist</h2>
            {(analytics?.lowStockProducts ?? []).length === 0 ? (
              <p className="text-sm text-[#475569]">All pieces are sufficiently stocked.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {analytics!.lowStockProducts.map((p) => (
                  <li key={p._id} className="flex justify-between rounded-xl bg-white p-3 border border-[#E5E7EB]">
                    <span>
                      {p.name} ({p.sku})
                    </span>
                    <span className="font-semibold text-[#92400E]">{p.stock} remaining</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {tab === 'products' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={createProduct}
            className="lg:col-span-5 rounded-2xl border border-[#E5E7EB] bg-[#FAFAF7] p-6 space-y-3"
          >
            <h2 className="font-serif text-xl text-[#0F172A] flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#2563EB]" /> Add New Piece
            </h2>
            <input
              required
              placeholder="Product Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="slug-like-this"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="SKU (ML-001)"
                value={newSku}
                onChange={(e) => setNewSku(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="number"
                min="1"
                placeholder="Price ($)"
                value={newPriceDollars}
                onChange={(e) => setNewPriceDollars(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
              />
              <input
                required
                type="number"
                min="0"
                placeholder="Stock"
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
              >
                <option value="home-objects">Home &amp; Objects</option>
                <option value="leather-goods">Leather Goods</option>
                <option value="fragrance">Fragrance</option>
              </select>
              <input
                required
                placeholder="Collection"
                value={newCollection}
                onChange={(e) => setNewCollection(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
              />
            </div>
            <textarea
              required
              rows={3}
              minLength={10}
              placeholder="Description..."
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
            />
            <div>
              <label className="block text-[11px] text-[#475569] mb-1">
                Product Image (PNG/JPEG/WebP, magic-byte verified)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImageUpload(file);
                }}
                className="text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#2563EB] py-2.5 text-xs font-medium text-white"
            >
              Create Product
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {products.map((p) => (
              <div
                key={p._id}
                className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white p-4 text-sm"
              >
                <div>
                  <p className="font-serif text-base text-[#0F172A]">{p.name}</p>
                  <p className="text-xs text-[#475569]">
                    {p.sku} &middot; {p.category} &middot; Stock: {p.stock}
                  </p>
                </div>
                <span className="font-semibold text-[#0F172A]">{formatPrice(p.priceCents)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'orders' && (
        <section className="space-y-3">
          {orders.map((o) => (
            <div
              key={o._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4 text-sm"
            >
              <div>
                <p className="font-semibold text-[#0F172A]">{o.orderNumber}</p>
                <p className="text-xs text-[#475569]">{formatDate(o.createdAt)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-[#0F172A]">{formatPrice(o.totalCents)}</span>
                <select
                  aria-label={`Status for ${o.orderNumber}`}
                  value={o.status}
                  onChange={(e) => void updateOrderStatus(o._id, e.target.value)}
                  className="rounded-full border border-[#E5E7EB] bg-[#FAFAF7] px-3 py-1 text-xs"
                >
                  <option value="pending_payment">pending_payment</option>
                  <option value="paid">paid</option>
                  <option value="processing">processing</option>
                  <option value="shipped">shipped</option>
                  <option value="delivered">delivered</option>
                  <option value="cancelled">cancelled</option>
                </select>
              </div>
            </div>
          ))}
        </section>
      )}

      {tab === 'customers' && (
        <section className="rounded-2xl border border-[#E5E7EB] bg-white overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAFAF7] border-b border-[#E5E7EB] text-[#0F172A]">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Verified</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="p-4 font-medium text-[#0F172A]">{u.name}</td>
                  <td className="p-4">{u.email}</td>
                  <td className="p-4 capitalize">{u.role}</td>
                  <td className="p-4">{u.emailVerified ? 'Yes' : 'Pending'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'audit' && (
        <section className="space-y-2">
          {logs.map((log) => (
            <div
              key={log._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-xs"
            >
              <span className="inline-flex items-center gap-2 font-medium text-[#0F172A]">
                <ShieldAlert className="h-3.5 w-3.5 text-[#C9A24B]" />
                {log.action}
              </span>
              <span>
                {log.actorRole} &middot; {log.resourceType} &middot; {log.status}
              </span>
              <span className="text-[#475569]">{formatDate(log.createdAt)}</span>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
