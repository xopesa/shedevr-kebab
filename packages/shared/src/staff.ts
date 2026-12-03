import type { StaffRole } from './constants';

/** Сотрудник в админке. Время — unix seconds. Вход — по логину и паролю. */
export interface StaffMemberDto {
  id: number;
  username: string;
  displayName: string;
  role: StaffRole;
  isActive: boolean;
  /** Необязательно: Telegram ID для уведомлений о заказах в бот. */
  telegramId: number | null;
  mustChangePassword: boolean;
  lastLoginAt: number | null;
  createdAt: number;
}

export interface CreateStaffInput {
  username: string;
  password: string;
  displayName: string;
  role: StaffRole;
  telegramId?: number | null;
}

export interface UpdateStaffInput {
  displayName?: string;
  role?: StaffRole;
  isActive?: boolean;
  telegramId?: number | null;
  /** Новый пароль (сброс администратором) — все сессии сотрудника завершаются. */
  password?: string;
}

/** Текущий сотрудник админ-панели. */
export interface AdminMe {
  id: number;
  username: string;
  displayName: string;
  role: StaffRole;
  mustChangePassword: boolean;
}

export interface AdminLoginResponse {
  token: string;
  expiresAt: number;
  me: AdminMe;
}

/** Смена своих данных: currentPassword обязателен всегда. */
export interface UpdateMeInput {
  currentPassword: string;
  username?: string;
  displayName?: string;
  newPassword?: string;
}

export const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
export const MIN_PASSWORD = 6;

export const normalizeUsername = (s: string) => s.trim().toLowerCase();

/** Порядок отображения ролей в списке. */
export const STAFF_ROLE_ORDER: readonly StaffRole[] = ['owner', 'admin', 'operator', 'kitchen', 'courier'];

/**
 * Какие роли может назначать/менять сотрудник:
 *   owner — любые (в т.ч. других owner и admin)
 *   admin — только operator, kitchen, courier
 *   остальные — никого
 */
export function manageableRoles(actor: StaffRole): readonly StaffRole[] {
  if (actor === 'owner') return STAFF_ROLE_ORDER;
  if (actor === 'admin') return ['operator', 'kitchen', 'courier'];
  return [];
}

/** Telegram user ID: положительное целое (сейчас до ~10^10, оставляем запас). */
export function isValidTelegramId(id: number): boolean {
  return Number.isSafeInteger(id) && id > 0 && id < 1e15;
}
