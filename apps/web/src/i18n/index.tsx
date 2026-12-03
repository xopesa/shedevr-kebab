import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { LocalizedText } from '@shedevr/shared';
import { uz, type Messages } from './uz';

/** 'auth.hello' | 'status.new' | ... — опечатка в ключе ловится компилятором. */
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaves<Messages>;

/** Формат дат и чисел (интерфейс только на узбекском). */
export const DATE_LOCALE = 'uz-UZ';

function lookup(dict: Messages, key: string): string | undefined {
  let node: unknown = dict;
  for (const part of key.split('.')) {
    if (node && typeof node === 'object') node = (node as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof node === 'string' ? node : undefined;
}

interface I18nValue {
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** Для контента меню: { uz } → строка. */
  tl: (text: LocalizedText | null | undefined) => string;
  /** Текст ошибки по коду API (errors.<code>), иначе — общий. */
  te: (code: string | null | undefined) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const value = useMemo<I18nValue>(
    () => ({
      t: (key, vars) => {
        let s = lookup(uz, key) ?? key;
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      },
      tl: (text) => text?.uz ?? '',
      te: (code) => lookup(uz, `errors.${code ?? 'generic'}`) ?? lookup(uz, 'errors.generic') ?? 'Xatolik',
    }),
    [],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n outside I18nProvider');
  return ctx;
}
