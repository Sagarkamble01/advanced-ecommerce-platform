const API_BASE = '/api/v1';

let cachedCsrfToken: string | null = null;

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function getCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedCsrfToken && !forceRefresh) return cachedCsrfToken;
  const res = await fetch(`${API_BASE}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ApiError(res.status, 'CSRF_FETCH_FAILED', 'Unable to initialize security token.');
  }
  const data = (await res.json()) as { csrfToken: string };
  cachedCsrfToken = data.csrfToken;
  return cachedCsrfToken;
}

export interface ApiFetchOptions extends RequestInit {
  skipRefresh?: boolean;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const headers = new Headers(options.headers);

  if (isMutation) {
    const token = await getCsrfToken();
    headers.set('x-csrf-token', token);
  }

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  // Automatically renew expired access cookie once using rotating refresh cookie
  if (res.status === 401 && !options.skipRefresh && !path.startsWith('/auth/')) {
    const csrf = await getCsrfToken();
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'x-csrf-token': csrf },
    });
    if (refreshRes.ok) {
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        method,
        headers,
        credentials: 'include',
      });
    }
  }

  // Refresh CSRF once if cookie was rotated/cleared
  if (res.status === 403 && isMutation) {
    const bodyClone = (await res.clone().json().catch(() => null)) as {
      error?: { code?: string };
    } | null;
    if (bodyClone?.error?.code === 'CSRF_INVALID') {
      const fresh = await getCsrfToken(true);
      headers.set('x-csrf-token', fresh);
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        method,
        headers,
        credentials: 'include',
      });
    }
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string };
  };

  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error?.code || 'REQUEST_FAILED',
      data?.error?.message || 'Unable to complete request.',
    );
  }

  return data as T;
}

export interface ProductVariantDTO {
  name: string;
  sku: string;
  priceCents: number;
  stock: number;
  colorHex?: string;
}

export interface ProductDTO {
  _id: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  craftsmanshipNotes?: string;
  priceCents: number;
  compareAtPriceCents?: number;
  category: string;
  collectionName: string;
  stock: number;
  images: Array<{ url: string; alt: string }>;
  variants: ProductVariantDTO[];
  featured: boolean;
  ratingAvg: number;
  reviewCount: number;
  isActive?: boolean;
}

export interface CartQuoteDTO {
  items: Array<{
    productId: string;
    name: string;
    slug: string;
    sku: string;
    variantName?: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
    availableStock: number;
    imageUrl?: string;
  }>;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  promoCode?: string;
}
