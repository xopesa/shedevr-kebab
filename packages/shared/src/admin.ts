// Типы админ-панели: заказы (оператор/админ) и редактор меню (админ).
import type { OrderSource, OrderStatus } from './constants';
import type { OrderDto } from './menu';

// ─── Заказы ─────────────────────────────────────────────────────────────────

export interface AdminOrderDto extends OrderDto {
  id: number;
  source: OrderSource;
  businessDate: string;
  confirmedByName: string | null;
  updatedAt: number;
}

export interface OrderHistoryEntry {
  from: OrderStatus | null;
  to: OrderStatus;
  at: number;
  staffName: string | null;
  note: string | null;
}

export interface ChangeOrderStatusInput {
  status: OrderStatus;
  /** Причина отмены (для cancelled). */
  reason?: string;
}

/** Какие переходы показывать кнопками (с учётом самовывоза). */
export function nextStatuses(status: OrderStatus, type: 'delivery' | 'pickup'): OrderStatus[] {
  switch (status) {
    case 'new':
      return ['preparing', 'cancelled'];
    case 'preparing':
      return ['ready', 'cancelled'];
    case 'ready':
      return type === 'delivery' ? ['delivering', 'cancelled'] : ['completed', 'cancelled'];
    case 'delivering':
      return ['completed', 'cancelled'];
    default:
      return [];
  }
}

// ─── Меню ───────────────────────────────────────────────────────────────────

export const MENU_TAGS = ['hit', 'new', 'spicy'] as const;
export type MenuTag = (typeof MENU_TAGS)[number];

export interface AdminMenuItem {
  id: number;
  categoryId: number;
  slug: string;
  name: string;
  description: string | null;
  price: number;
  oldPrice: number | null;
  imageKey: string | null;
  imageUrl: string | null;
  weightGrams: number | null;
  tags: string[];
  sortOrder: number;
  isActive: boolean;
  isAvailable: boolean;
  groupIds: number[];
}

export interface AdminCategory {
  id: number;
  slug: string;
  name: string;
  icon: string | null;
  imageKey: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  items: AdminMenuItem[];
}

export interface AdminModifier {
  id: number;
  name: string;
  priceDelta: number;
  isDefault: boolean;
  isAvailable: boolean;
}

export interface AdminModifierGroup {
  id: number;
  name: string;
  internalName: string | null;
  /** Обязательный выбор ровно одного варианта (размер) или необязательные добавки. */
  required: boolean;
  multiple: boolean;
  maxSelect: number | null;
  modifiers: AdminModifier[];
  usedBy: number;
}

export interface AdminMenuResponse {
  categories: AdminCategory[];
  groups: AdminModifierGroup[];
  mediaBase: string;
}

export interface CategoryInput {
  name: string;
  icon?: string | null;
  imageKey?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

export interface MenuItemInput {
  categoryId: number;
  name: string;
  description?: string | null;
  price: number;
  oldPrice?: number | null;
  imageKey?: string | null;
  weightGrams?: number | null;
  tags?: string[];
  sortOrder?: number;
  isActive?: boolean;
  isAvailable?: boolean;
  groupIds?: number[];
}

export interface ModifierGroupInput {
  name: string;
  internalName?: string | null;
  required: boolean;
  multiple: boolean;
  maxSelect?: number | null;
  /** Полный список вариантов: с id — обновить, без id — создать, отсутствующие — удалить. */
  modifiers: { id?: number; name: string; priceDelta: number; isDefault?: boolean; isAvailable?: boolean }[];
}

export interface UploadResponse {
  key: string;
  url: string;
}
