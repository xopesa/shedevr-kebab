import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AdminLoginResponse, AdminMe } from '@shedevr/shared';
import { api, ApiRequestError, setAuthToken, setUnauthorizedHandler } from '../lib/api';

/** Отдельный ключ: админ-сессия не пересекается с клиентской (другой сайт, но на всякий случай). */
const TOKEN_KEY = 'shedevr.admin.token';

type Status = 'loading' | 'in' | 'out';

interface AdminAuthValue {
  status: Status;
  me: AdminMe | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  /** После смены своих данных: новый профиль и (если менялся пароль) новый токен. */
  update: (me: AdminMe, token?: string) => void;
}

const Ctx = createContext<AdminAuthValue | null>(null);

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeToken(token: string | null) {
  setAuthToken(token);
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* приватный режим */
  }
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<AdminMe | null>(null);

  const logout = useCallback(() => {
    storeToken(null);
    setMe(null);
    setStatus('out');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    const token = readToken();
    if (!token) {
      setStatus('out');
      return;
    }
    setAuthToken(token);
    api<AdminMe>('/admin/auth/me')
      .then((m) => {
        setMe(m);
        setStatus('in');
      })
      .catch((e) => {
        // Сеть недоступна — не выкидываем, пробуем ещё раз при следующем открытии
        if (e instanceof ApiRequestError && e.status === 401) logout();
        else setStatus('out');
      });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api<AdminLoginResponse>('/admin/auth/login', { body: { username, password } });
    storeToken(res.token);
    setMe(res.me);
    setStatus('in');
  }, []);

  const update = useCallback((m: AdminMe, token?: string) => {
    if (token) storeToken(token);
    setMe(m);
  }, []);

  const value = useMemo(() => ({ status, me, login, logout, update }), [status, me, login, logout, update]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdminAuth(): AdminAuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAdminAuth outside AdminAuthProvider');
  return v;
}
