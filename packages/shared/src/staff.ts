import type { StaffRole } from './constants';

/** Сотрудник в админке. Время — unix seconds. */
export interface StaffMemberDto {
  id: number;
  telegramId: number;
  displayName: string;
  role: StaffRole;
  locationId: number | null;
  isActive: boolean;
  /** Данные из профиля Telegram — появляются после первого входа сотрудника. */
  username: string | null;
  photoUrl: string | null;
  lastSeenAt: number | null;
  hasLoggedIn: boolean;
  /** Бот может писать сотруднику (нажал /start) — без этого уведомления о заказах не дойдут. */
  canMessage: boolean;
  /** Владелец из OWNER_TELEGRAM_ID: роль и доступ не меняются из админки. */
  isProtected: boolean;
  createdAt: number;
}

export interface CreateStaffInput {
  telegramId: number;
  displayName?: string;
  role: StaffRole;
  locationId?: number | null;
}

export interface UpdateStaffInput {
  displayName?: string;
  role?: StaffRole;
  isActive?: boolean;
  locationId?: number | null;
}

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
