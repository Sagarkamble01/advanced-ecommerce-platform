'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch, type CartQuoteDTO } from '@/lib/api';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'customer' | 'admin';
  emailVerified: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  cartCount: number;
  cart: CartQuoteDTO | null;
  refreshUser: () => Promise<void>;
  refreshCart: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [cart, setCart] = useState<CartQuoteDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCart = useCallback(async () => {
    try {
      const res = await apiFetch<{ cart: CartQuoteDTO }>('/cart');
      setCart(res.cart);
    } catch {
      setCart(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: AuthUser }>('/auth/me');
      setUser(res.user);
      await refreshCart();
    } catch {
      setUser(null);
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, [refreshCart]);

  useEffect(() => {
    let active = true;
    apiFetch<{ user: AuthUser }>('/auth/me')
      .then(async (res) => {
        if (!active) return;
        setUser(res.user);
        try {
          const c = await apiFetch<{ cart: CartQuoteDTO }>('/cart');
          if (active) setCart(c.cart);
        } catch {
          if (active) setCart(null);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
          setCart(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', skipRefresh: true });
    } finally {
      setUser(null);
      setCart(null);
    }
  }, []);

  const cartCount = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <AuthContext.Provider
      value={{ user, loading, cartCount, cart, refreshUser, refreshCart, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
