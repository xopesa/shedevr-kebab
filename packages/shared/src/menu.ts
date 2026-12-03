import type {
  LocalizedText,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
} from './constants';

// ─── Меню и информация о заведении (GET /api/menu) ──────────────────────────

export interface ModifierDto {
  id: number;
  name: LocalizedText;
  priceDelta: number;
  isDefault: boolean;
  maxQuantity: number;
  isAvailable: boolean;
}

export interface ModifierGroupDto {
  id: number;
  name: LocalizedText;
  selection: 'single' | 'multiple';
  /** Уже с учётом переопределения для конкретного блюда. */
  minSelect: number;
  maxSelect: number | null;
  modifiers: ModifierDto[];
}

export interface MenuItemDto {
  id: number;
  slug: string;
  categoryId: number;
  name: LocalizedText;
  description: LocalizedText | null;
  price: number;
  oldPrice: number | null;
  imageUrl: string | null;
  weightGrams: number | null;
  tags: string[];
  isAvailable: boolean;
  modifierGroups: ModifierGroupDto[];
}

export interface CategoryDto {
  id: number;
  slug: string;
  name: LocalizedText;
  description: LocalizedText | null;
  icon: string | null;
  imageUrl: string | null;
  items: MenuItemDto[];
}

export interface WorkingHoursDto {
  weekday: number;
  opensAt: string;
  closesAt: string;
  isClosed: boolean;
}

export interface DeliveryZoneDto {
  id: number;
  name: string;
  deliveryFee: number;
  minOrderAmount: number;
  freeDeliveryFrom: number | null;
  etaMinutes: number;
  /** Цена доставки согласуется с клиентом по телефону (deliveryFee не применяется). */
  feeNegotiable: boolean;
  /** Пояснение для клиента при оформлении. */
  note: string | null;
}

export interface StoreInfoDto {
  cafeName: string;
  location: {
    id: number;
    name: LocalizedText;
    address: string;
    phone: string | null;
    lat: number | null;
    lng: number | null;
    deliveryEnabled: boolean;
    pickupEnabled: boolean;
    pickupEtaMinutes: number;
    minOrderAmount: number;
  };
  /** Открыто ли прямо сейчас (по графику Asia/Tashkent) и принимаются ли заказы. */
  isOpen: boolean;
  acceptingOrders: boolean;
  workingHours: WorkingHoursDto[];
  deliveryZones: DeliveryZoneDto[];
  paymentMethods: PaymentMethod[];
  card: { number: string; holder: string; bank?: string } | null;
}

export interface MenuResponse {
  store: StoreInfoDto;
  categories: CategoryDto[];
}

// ─── Заказ ──────────────────────────────────────────────────────────────────

export interface OrderItemInput {
  menuItemId: number;
  quantity: number;
  comment?: string;
  modifiers: { modifierId: number; quantity: number }[];
}

export interface CreateOrderInput {
  type: OrderType;
  paymentMethod: PaymentMethod;
  customerName: string;
  phone: string;
  address?: {
    addressLine: string;
    entrance?: string;
    floor?: string;
    apartment?: string;
    landmark?: string;
    lat?: number;
    lng?: number;
  };
  /** Зона доставки, выбранная клиентом (обязательна, если зон больше одной). */
  deliveryZoneId?: number;
  comment?: string;
  /** Сдача с купюры (для cash). */
  changeFrom?: number;
  items: OrderItemInput[];
}

export interface OrderDto {
  publicId: string;
  dailyNumber: number;
  status: OrderStatus;
  type: OrderType;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  customerName: string;
  customerPhone: string;
  addressLine: string | null;
  entrance: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  comment: string | null;
  changeFrom: number | null;
  subtotal: number;
  deliveryFee: number;
  /** Доставка «по договорённости»: deliveryFee = 0, итог без учёта доставки. */
  deliveryFeeNegotiable: boolean;
  deliveryZoneName: string | null;
  discountTotal: number;
  total: number;
  items: {
    name: LocalizedText;
    quantity: number;
    unitPrice: number;
    modifiersTotal: number;
    lineTotal: number;
    comment: string | null;
    modifiers: { name: LocalizedText; quantity: number; priceDelta: number }[];
  }[];
  cancelReason: string | null;
  /** unix seconds */
  createdAt: number;
  confirmedAt: number | null;
  readyAt: number | null;
  deliveringAt: number | null;
  completedAt: number | null;
  cancelledAt: number | null;
  /** Реквизиты — только для card_transfer, пока не оплачено. */
  card: { number: string; holder: string; bank?: string } | null;
  storePhone: string | null;
}

/** Цена одной позиции: (цена блюда + модификаторы) × количество. */
export function calcLineTotal(
  price: number,
  modifiers: { priceDelta: number; quantity: number }[],
  quantity: number,
): { modifiersTotal: number; lineTotal: number } {
  const modifiersTotal = modifiers.reduce((s, m) => s + m.priceDelta * m.quantity, 0);
  return { modifiersTotal, lineTotal: (price + modifiersTotal) * quantity };
}
