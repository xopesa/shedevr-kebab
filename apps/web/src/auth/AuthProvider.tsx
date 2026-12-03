import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AuthResponse, AuthUser, Locale, TelegramWidgetData } from '@shedevr/shared';
import { api, ApiRequestError, setAuthToken, setUnauthorizedHandler } from '../lib/api';
import { getWebApp, initMiniApp, isMiniApp } from '../lib/telegram';
import { useI18n } from '../i18n';

const TOKEN_KEY = 'shedevr.token';

type Status = 'loading' | 'authenticated' | 'anonymous' | 'error';

interface AuthValue {
  status: Status;
  user: AuthUser | null;
  /** Код ошибки входа (для перевода errors.*), если status === 'error'. */
  errorCode: string | null;
  inMiniApp: boolean;
  loginWithWidget: (data: TelegramWidgetData) => Promise<void>;
  loginDev: (telegramId: number) => Promise<void>;
  logout: () => void;
  /** Обновить пользователя после изменения профиля (телефон, язык). */
  setUser: (u: AuthUser) => void;
  retry: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeToken(token: string | null): void {
  setAuthToken(token);
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setLocale } = useI18n();
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const inMiniApp = useRef(isMiniApp()).current;

  const applyUser = useCallback(
    (u: AuthUser) => {
      setUserState(u);
      setLocale(u.locale as Locale);
    },
    [setLocale],
  );

  const applySession = useCallback(
    (res: AuthResponse) => {
      storeToken(res.token);
      applyUser(res.user);
      setErrorCode(null);
      setStatus('authenticated');
    },
    [applyUser],
  );

  const logout = useCallback(() => {
    storeToken(null);
    setUserState(null);
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Автовход: в Mini App — всегда свежий initData; в браузере — сохранённый токен.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStatus('loading');
      try {
        if (inMiniApp) {
          initMiniApp();
          const res = await api<AuthResponse>('/auth/miniapp', {
            body: { initData: getWebApp()!.initData },
          });
          if (!cancelled) applySession(res);
          return;
        }
        const token = readStoredToken();
        if (!token) {
          if (!cancelled) setStatus('anonymous');
          return;
        }
        setAuthToken(token);
        const me = await api<AuthUser>('/auth/me');
        if (!cancelled) {
          applyUser(me);
          setStatus('authenticated');
        }
      } catch (e) {
        if (cancelled) return;
        const code = e instanceof ApiRequestError ? e.code : 'generic';
        if (!inMiniApp && e instanceof ApiRequestError && e.status === 401) {
          logout();
        } else {
          setErrorCode(code);
          setStatus('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inMiniApp, attempt, applySession, applyUser, logout]);

  const loginWithWidget = useCallback(
    async (data: TelegramWidgetData) => {
      applySession(await api<AuthResponse>('/auth/widget', { body: data }));
    },
    [applySession],
  );

  const loginDev = useCallback(
    async (telegramId: number) => {
      applySession(await api<AuthResponse>('/auth/dev', { body: { telegramId } }));
    },
    [applySession],
  );

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      errorCode,
      inMiniApp,
      loginWithWidget,
      loginDev,
      logout,
      setUser: applyUser,
      retry: () => setAttempt((n) => n + 1),
    }),
    [status, user, errorCode, inMiniApp, loginWithWidget, loginDev, logout, applyUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
