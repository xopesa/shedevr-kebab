import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CategoryDto, MenuItemDto, MenuResponse, StoreInfoDto } from '@shedevr/shared';
import { api, ApiRequestError } from '../lib/api';

interface MenuValue {
  status: 'loading' | 'ready' | 'error';
  errorCode: string | null;
  store: StoreInfoDto | null;
  categories: CategoryDto[];
  itemById: Map<number, MenuItemDto>;
  itemBySlug: Map<string, MenuItemDto>;
  categoryById: Map<number, CategoryDto>;
  reload: () => void;
}

const MenuContext = createContext<MenuValue | null>(null);

/** Меню грузится один раз при старте и обновляется раз в 2 минуты (стоп-лист, «открыто/закрыто»). */
export function MenuProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<MenuResponse | null>(null);
  const [status, setStatus] = useState<MenuValue['status']>('loading');
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<MenuResponse>('/menu'));
      setStatus('ready');
      setErrorCode(null);
    } catch (e) {
      setErrorCode(e instanceof ApiRequestError ? e.code : 'generic');
      setStatus((s) => (s === 'ready' ? s : 'error'));
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 120_000);
    return () => window.clearInterval(id);
  }, [load]);

  const value = useMemo<MenuValue>(() => {
    const categories = data?.categories ?? [];
    const items = categories.flatMap((c) => c.items);
    return {
      status,
      errorCode,
      store: data?.store ?? null,
      categories,
      itemById: new Map(items.map((i) => [i.id, i])),
      itemBySlug: new Map(items.map((i) => [i.slug, i])),
      categoryById: new Map(categories.map((c) => [c.id, c])),
      reload: () => {
        setStatus('loading');
        void load();
      },
    };
  }, [data, status, errorCode, load]);

  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}

export function useMenu(): MenuValue {
  const ctx = useContext(MenuContext);
  if (!ctx) throw new Error('useMenu outside MenuProvider');
  return ctx;
}
