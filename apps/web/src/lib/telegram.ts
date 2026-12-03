/**
 * Обёртка над официальным Telegram Mini App SDK (telegram-web-app.js, подключён в index.html).
 * Типы — минимально необходимые.
 */

export interface TgContactResult {
  status: 'sent' | 'cancelled';
  /** Подписанная строка (формат как initData) — отправляем на сервер для проверки. */
  response?: string;
  responseUnsafe?: {
    contact: { phone_number: string; first_name: string; last_name?: string; user_id: number };
    auth_date: string;
    hash: string;
  };
}

interface TgWebApp {
  initData: string;
  initDataUnsafe: {
    user?: { id: number; first_name: string; language_code?: string };
    start_param?: string;
  };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  isVersionAtLeast(version: string): boolean;
  ready(): void;
  expand(): void;
  close(): void;
  requestContact(callback?: (shared: boolean, result?: TgContactResult) => void): void;
  showAlert(message: string, callback?: () => void): void;
  showConfirm(message: string, callback?: (ok: boolean) => void): void;
  HapticFeedback?: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

export function getWebApp(): TgWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

/** Внутри Telegram initData непустой; в обычном браузере SDK загружен, но initData = ''. */
export function isMiniApp(): boolean {
  return Boolean(getWebApp()?.initData);
}

export function initMiniApp(): void {
  const wa = getWebApp();
  if (!wa?.initData) return;
  wa.ready();
  wa.expand();
}

export function canRequestContact(): boolean {
  const wa = getWebApp();
  return Boolean(wa?.initData && wa.isVersionAtLeast('6.9'));
}

/**
 * Просит пользователя поделиться номером (нативный диалог Telegram).
 * Возвращает подписанную строку `response` или null, если пользователь отказался.
 */
export function requestContact(): Promise<string | null> {
  return new Promise((resolve) => {
    const wa = getWebApp();
    if (!wa || !canRequestContact()) return resolve(null);
    wa.requestContact((shared, result) => {
      resolve(shared && result?.status === 'sent' && result.response ? result.response : null);
    });
  });
}

/** Подтверждение: нативный диалог в Mini App (window.confirm там ненадёжен), иначе — браузерный. */
export function confirmDialog(message: string): Promise<boolean> {
  const wa = getWebApp();
  if (wa?.initData) return new Promise((resolve) => wa.showConfirm(message, (ok) => resolve(ok)));
  return Promise.resolve(window.confirm(message));
}

export function haptic(type: 'success' | 'error' | 'warning'): void {
  getWebApp()?.HapticFeedback?.notificationOccurred(type);
}
