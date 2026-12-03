// Общие константы для API (Workers) и фронтенда (React).
// Коды — на английском (стабильные значения в БД), подписи — через i18n-словари.

export const LOCALES = ['uz'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'uz';

/** Локализованный текст для контента меню. `uz` обязателен, остальные — по мере перевода. */
export type LocalizedText = { uz: string } & Partial<Record<Exclude<Locale, 'uz'>, string>>;

/**
 * Статусы заказа (реальный процесс кафе):
 *   new        (Yangi)          — создан клиентом, ждёт звонка оператора
 *   preparing  (Tayyorlanmoqda) — оператор подтвердил по телефону → заказ на кухне
 *   ready      (Tayyor)         — повар отдал
 *   delivering (Kuryerda)       — у курьера (только доставка)
 *   completed  (Yakunlandi)
 *   cancelled  (Bekor qilindi)
 */
export const ORDER_STATUSES = [
  'new',
  'preparing',
  'ready',
  'delivering',
  'completed',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Разрешённые переходы. Для самовывоза ready → completed (delivering запрещён) — проверяется в сервисе заказов. */
export const STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['delivering', 'completed', 'cancelled'],
  delivering: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

/** Экран кухни: только подтверждённые заказы. Звуковой сигнал — при появлении нового preparing. */
export const KITCHEN_STATUSES = ['preparing', 'ready'] as const satisfies readonly OrderStatus[];
/** Экран оператора/админа: все активные, включая неподтверждённые new. */
export const ACTIVE_STATUSES = ['new', 'preparing', 'ready', 'delivering'] as const satisfies readonly OrderStatus[];

export const ORDER_TYPES = ['delivery', 'pickup'] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

export const ORDER_SOURCES = ['miniapp', 'web', 'admin'] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

/** cash = Naqd, card_transfer = Karta orqali (реквизиты из settings['payment.card']). */
export const PAYMENT_METHODS = ['cash', 'card_transfer'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** unpaid → paid: card_transfer — при подтверждении оператором, cash — при завершении заказа. */
export const PAYMENT_STATUSES = ['unpaid', 'paid', 'refunded'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/**
 * Роли сотрудников:
 *   owner    — всё, включая сотрудников и настройки
 *   admin    — меню, стоп-лист, заказы, статистика
 *   operator — принимает новые заказы: звонит клиенту, подтверждает/отменяет; видит все активные заказы
 *   kitchen  — экран кухни: preparing → ready, стоп-лист
 *   courier  — ready → delivering → completed
 */
export const STAFF_ROLES = ['owner', 'admin', 'operator', 'kitchen', 'courier'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Кому приходит уведомление о новом заказе в личку бота (если у филиала не задан общий orders-чат). */
export const NEW_ORDER_NOTIFY_ROLES = ['owner', 'admin', 'operator'] as const satisfies readonly StaffRole[];

export const STATUS_ACTOR_TYPES = ['customer', 'staff', 'system'] as const;
export const STATUS_CHANGE_VIA = ['storefront', 'kds', 'telegram', 'admin', 'system'] as const;

export const MODIFIER_SELECTION = ['single', 'multiple'] as const;
/** radius/polygon — зона по координатам; manual — клиент выбирает зону сам («Mirbozor ichida» / «tashqarisiga»). */
export const DELIVERY_ZONE_TYPES = ['radius', 'polygon', 'manual'] as const;

/** Ключи таблицы settings и типы их значений. */
export interface SettingsMap {
  'cafe.name': string;
  /** Реквизиты для «Karta orqali». Показываются клиенту на шаге оплаты. */
  'payment.card': { number: string; holder: string; bank?: string };
  'payment.methods': PaymentMethod[];
}
export type SettingsKey = keyof SettingsMap;

/** Валюта: so'm, целые числа, без копеек. */
export const CURRENCY = { code: 'UZS', symbol: "so'm", fractionDigits: 0 } as const;
