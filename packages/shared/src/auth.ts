import type { Locale, StaffRole } from './constants';

/** Пользователь, как его видит фронтенд после входа. */
export interface AuthUser {
  id: number;
  telegramId: number;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  photoUrl: string | null;
  phone: string | null;
  phoneVerified: boolean;
  locale: Locale;
  /** null — обычный клиент. */
  staff: { id: number; role: StaffRole; locationId: number | null; displayName: string } | null;
}

export interface AuthResponse {
  token: string;
  /** unix seconds */
  expiresAt: number;
  user: AuthUser;
}

/** Данные, которые Telegram Login Widget передаёт в onauth-колбэк. */
export interface TelegramWidgetData {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}
