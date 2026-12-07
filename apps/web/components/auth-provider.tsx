'use client';

/**
 * Who is logged in, for any client component:
 *   const { user, loading, login, signup, logout } = useAuth();
 * user is null for guests. Check user.role ('customer' | 'staff' | 'admin') to show staff-only UI.
 */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { clearTokens, getAccessToken, saveTokens, type User } from '@/lib/auth';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  signup: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

// api() refreshes an expired token by itself; if that fails the tokens are cleared and this is null.
const loadUser = () => (getAccessToken() ? api<User>('/api/auth/me').catch(() => null) : Promise.resolve(null));

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setUser(await loadUser());
    setLoading(false);
  }, []);

  useEffect(() => {
    loadUser().then((u) => {
      setUser(u);
      setLoading(false);
    });
  }, []);

  const enter = async (path: string, body: object) => {
    const res = await api<{ accessToken: string; refreshToken: string; user: User }>(path, { method: 'POST', body });
    saveTokens(res);
    setUser(res.user);
    return res.user;
  };

  const value: AuthState = {
    user,
    loading,
    reload,
    login: (email, password) => enter('/api/auth/login', { email, password }),
    signup: (name, email, password) => enter('/api/auth/signup', { name, email, password }),
    logout: async () => {
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) await api('/api/auth/logout', { method: 'POST', body: { refreshToken } }).catch(() => {});
      clearTokens();
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth() must be used inside <AuthProvider>');
  return ctx;
}
