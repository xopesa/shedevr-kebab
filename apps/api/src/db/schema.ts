/**
 * Схема Cloudflare D1 (SQLite) для Drizzle ORM.
 *
 * Соглашения:
 *  - Деньги: INTEGER, so'm, без копеек.
 *  - Время: INTEGER unixepoch (секунды, UTC). Бизнес-день считается в Asia/Tashkent (UTC+5)
 *    и хранится в orders.business_date ('YYYY-MM-DD') — для статистики и дневной нумерации.
 *  - Telegram ID / chat ID: INTEGER (до 52 бит — помещается в JS number без потерь).
 *  - Телефон: '+998XXXXXXXXX'.
 *  - Контент меню мультиязычный: JSON { uz } (тип LocalizedText).
 *  - Позиции заказа хранят снимок названий и цен — правка меню не меняет историю.
 *
 * Процесс заказа:
 *  клиент оформляет → status='new' → уведомление в бот (orders-чат или личка операторов)
 *  → оператор звонит → «✅ Tasdiqlash» → status='preparing' (+ payment_status='paid' для card_transfer)
 *  → кухня (polling 5 c, звук) → ready → delivering (доставка) → completed.
 */
import { relations, sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import {
  DELIVERY_ZONE_TYPES,
  LOCALES,
  MODIFIER_SELECTION,
  ORDER_SOURCES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  STAFF_ROLES,
  STATUS_ACTOR_TYPES,
  STATUS_CHANGE_VIA,
  type LocalizedText,
} from '@shedevr/shared';

// ─── helpers ────────────────────────────────────────────────────────────────

const createdAt = () =>
  integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`);
const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`)
    .$onUpdate(() => new Date());
const ts = (name: string) => integer(name, { mode: 'timestamp' });
const bool = (name: string) => integer(name, { mode: 'boolean' });
const i18n = (name: string) => text(name, { mode: 'json' }).$type<LocalizedText>();

// ─── Филиалы (на старте один, структура готова к нескольким) ────────────────

export const locations = sqliteTable('locations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: i18n('name').notNull(),
  address: text('address').notNull(),
  phone: text('phone'),
  lat: real('lat'),
  lng: real('lng'),
  timezone: text('timezone').notNull().default('Asia/Tashkent'),
  isActive: bool('is_active').notNull().default(true),
  /** Временная пауза приёма заказов («кухня перегружена»), не трогая график. */
  isAcceptingOrders: bool('is_accepting_orders').notNull().default(true),
  deliveryEnabled: bool('delivery_enabled').notNull().default(true),
  pickupEnabled: bool('pickup_enabled').notNull().default(true),
  pickupEtaMinutes: integer('pickup_eta_minutes').notNull().default(20),
  minOrderAmount: integer('min_order_amount').notNull().default(0),
  /**
   * Закрытый TG-чат, куда падают новые заказы с кнопками [✅ Tasdiqlash] [❌ Bekor qilish].
   * null → уведомление уходит в личку каждому активному owner/admin/operator.
   */
  ordersChatId: integer('orders_chat_id'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const workingHours = sqliteTable(
  'working_hours',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    /** 0 = Yakshanba (вс) … 6 = Shanba (сб). Несколько строк на день = перерывы. */
    weekday: integer('weekday').notNull(),
    opensAt: text('opens_at').notNull(), // 'HH:MM'
    closesAt: text('closes_at').notNull(), // 'HH:MM'; меньше opensAt → работа через полночь
    isClosed: bool('is_closed').notNull().default(false),
  },
  (t) => [
    index('working_hours_location_idx').on(t.locationId, t.weekday),
    check('working_hours_weekday_chk', sql`${t.weekday} BETWEEN 0 AND 6`),
  ],
);

export const deliveryZones = sqliteTable(
  'delivery_zones',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type', { enum: DELIVERY_ZONE_TYPES }).notNull().default('radius'),
    radiusMeters: integer('radius_meters'),
    /** Для type='polygon': [[lat, lng], ...] */
    polygon: text('polygon', { mode: 'json' }).$type<[number, number][]>(),
    deliveryFee: integer('delivery_fee').notNull().default(0),
    /** Цена доставки согласуется по звонку (напр. «за пределы Мирбазара — 50/50»). */
    feeNegotiable: bool('fee_negotiable').notNull().default(false),
    /** Пояснение для клиента при выборе зоны. */
    note: text('note'),
    minOrderAmount: integer('min_order_amount').notNull().default(0),
    /** Бесплатная доставка от суммы (null — никогда). */
    freeDeliveryFrom: integer('free_delivery_from'),
    etaMinutes: integer('eta_minutes').notNull().default(45),
    /** При пересечении зон выигрывает меньший priority. */
    priority: integer('priority').notNull().default(0),
    isActive: bool('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('delivery_zones_location_idx').on(t.locationId, t.isActive),
    check('delivery_zones_fee_chk', sql`${t.deliveryFee} >= 0`),
  ],
);

// ─── Меню ───────────────────────────────────────────────────────────────────

export const categories = sqliteTable(
  'categories',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    slug: text('slug').notNull().unique(),
    name: i18n('name').notNull(),
    description: i18n('description'),
    /** Эмодзи-иконка для вкладок категорий и заглушки фото (🌯, 🍔, 🍕). */
    icon: text('icon'),
    /** Ключ объекта в R2 (MEDIA), напр. 'categories/12/ab3f.webp' */
    imageKey: text('image_key'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: bool('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('categories_sort_idx').on(t.isActive, t.sortOrder)],
);

export const menuItems = sqliteTable(
  'menu_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    slug: text('slug').notNull().unique(),
    name: i18n('name').notNull(),
    description: i18n('description'),
    price: integer('price').notNull(),
    /** Зачёркнутая «старая» цена для акций. */
    oldPrice: integer('old_price'),
    imageKey: text('image_key'),
    weightGrams: integer('weight_grams'),
    /** Метки витрины: 'hit' | 'new' | 'spicy' | 'vegan' ... */
    tags: text('tags', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Скрыто из меню совсем (снято с продажи). */
    isActive: bool('is_active').notNull().default(true),
    /** Стоп-лист: блюдо видно, но «Tugadi», заказать нельзя. */
    isAvailable: bool('is_available').notNull().default(true),
    stopListedAt: ts('stop_listed_at'),
    stopListedBy: integer('stop_listed_by').references(() => staffMembers.id, {
      onDelete: 'set null',
    }),
    /** Необязательный учёт остатков: при 0 — автоматически в стоп-лист. null = не считаем. */
    stockQty: integer('stock_qty'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('menu_items_category_idx').on(t.categoryId, t.isActive, t.sortOrder),
    check('menu_items_price_chk', sql`${t.price} >= 0`),
  ],
);

/** Группа модификаторов: «Lavash turi», «Qo'shimchalar», «Sous». Переиспользуется между блюдами. */
export const modifierGroups = sqliteTable(
  'modifier_groups',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: i18n('name').notNull(),
    /** Подпись только для админки, напр. «Соусы (для донеров)». */
    internalName: text('internal_name'),
    selection: text('selection', { enum: MODIFIER_SELECTION }).notNull().default('multiple'),
    /** min > 0 → группа обязательна. */
    minSelect: integer('min_select').notNull().default(0),
    /** null → без ограничения. */
    maxSelect: integer('max_select'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      'modifier_groups_minmax_chk',
      sql`${t.minSelect} >= 0 AND (${t.maxSelect} IS NULL OR ${t.maxSelect} >= ${t.minSelect})`,
    ),
  ],
);

export const modifiers = sqliteTable(
  'modifiers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    groupId: integer('group_id')
      .notNull()
      .references(() => modifierGroups.id, { onDelete: 'cascade' }),
    name: i18n('name').notNull(),
    /** Надбавка к цене блюда (может быть 0). */
    priceDelta: integer('price_delta').notNull().default(0),
    isDefault: bool('is_default').notNull().default(false),
    /** Сколько раз можно взять (напр. «Pishloq ×3»). */
    maxQuantity: integer('max_quantity').notNull().default(1),
    /** Стоп-лист модификатора. */
    isAvailable: bool('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('modifiers_group_idx').on(t.groupId, t.sortOrder),
    check('modifiers_qty_chk', sql`${t.maxQuantity} >= 1`),
  ],
);

/** Какие группы модификаторов есть у блюда (+ переопределение min/max для конкретного блюда). */
export const menuItemModifierGroups = sqliteTable(
  'menu_item_modifier_groups',
  {
    menuItemId: integer('menu_item_id')
      .notNull()
      .references(() => menuItems.id, { onDelete: 'cascade' }),
    groupId: integer('group_id')
      .notNull()
      .references(() => modifierGroups.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    minSelectOverride: integer('min_select_override'),
    maxSelectOverride: integer('max_select_override'),
  },
  (t) => [
    primaryKey({ columns: [t.menuItemId, t.groupId] }),
    index('mimg_group_idx').on(t.groupId),
  ],
);

// ─── Пользователи и сотрудники ──────────────────────────────────────────────

/** Клиент. Вход только через Telegram (Mini App initData или Login Widget), поэтому telegram_id обязателен. */
export const users = sqliteTable(
  'users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    telegramId: integer('telegram_id').notNull().unique(),
    username: text('username'),
    firstName: text('first_name'),
    lastName: text('last_name'),
    photoUrl: text('photo_url'),
    /** +998XXXXXXXXX — последний использованный, для автозаполнения формы заказа. */
    phone: text('phone'),
    /** true — номер получен через requestContact (подписан Telegram), false — введён вручную. */
    phoneVerified: bool('phone_verified').notNull().default(false),
    locale: text('locale', { enum: LOCALES }).notNull().default('uz'),
    /** Бот может писать пользователю (нажал /start или allows_write_to_pm). */
    canMessage: bool('can_message').notNull().default(false),
    isBlocked: bool('is_blocked').notNull().default(false),
    lastSeenAt: ts('last_seen_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('users_phone_idx').on(t.phone)],
);

export const addresses = sqliteTable(
  'addresses',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: text('label'), // «Uy», «Ish»
    addressLine: text('address_line').notNull(),
    entrance: text('entrance'), // podyezd
    floor: text('floor'), // qavat
    apartment: text('apartment'), // xonadon
    landmark: text('landmark'), // mo'ljal
    lat: real('lat'),
    lng: real('lng'),
    isDefault: bool('is_default').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('addresses_user_idx').on(t.userId)],
);

/**
 * Сотрудник. Владелец добавляет по Telegram ID ещё ДО первого входа человека,
 * поэтому ключ — telegram_id, а user_id привязывается при первом логине.
 */
export const staffMembers = sqliteTable(
  'staff_members',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Логин в админ-панель (нижний регистр). */
    username: text('username').notNull().unique(),
    /** PBKDF2-SHA256: 'pbkdf2$<iterations>$<salt b64>$<hash b64>'. */
    passwordHash: text('password_hash').notNull(),
    /** Увеличивается при смене пароля/отключении — старые сессии перестают действовать. */
    sessionVersion: integer('session_version').notNull().default(1),
    /** Стоит стандартный пароль — в админке показываем предупреждение. */
    mustChangePassword: bool('must_change_password').notNull().default(false),
    /** Защита от перебора пароля. */
    failedLogins: integer('failed_logins').notNull().default(0),
    lockedUntil: ts('locked_until'),
    lastLoginAt: ts('last_login_at'),
    /** Необязательно: Telegram для уведомлений о заказах (вход в админку — только по паролю). */
    telegramId: integer('telegram_id').unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    displayName: text('display_name').notNull(),
    role: text('role', { enum: STAFF_ROLES }).notNull(),
    /** null — доступ ко всем филиалам. */
    locationId: integer('location_id').references(() => locations.id, { onDelete: 'set null' }),
    isActive: bool('is_active').notNull().default(true),
    /** staff_members.id того, кто добавил (без FK, чтобы не мешать удалению). */
    addedBy: integer('added_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('staff_role_idx').on(t.role, t.isActive)],
);

// ─── Заказы ─────────────────────────────────────────────────────────────────

export const orders = sqliteTable(
  'orders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Неугадываемый ID для ссылки отслеживания (/order/:publicId). */
    publicId: text('public_id').notNull().unique(),
    /** Короткий номер на день: #042. Сбрасывается каждый бизнес-день. */
    dailyNumber: integer('daily_number').notNull(),
    /** 'YYYY-MM-DD' по Asia/Tashkent. */
    businessDate: text('business_date').notNull(),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Ключ идемпотентности от клиента — защита от двойного нажатия «Buyurtma berish». */
    idempotencyKey: text('idempotency_key').unique(),

    type: text('type', { enum: ORDER_TYPES }).notNull(),
    status: text('status', { enum: ORDER_STATUSES }).notNull().default('new'),
    source: text('source', { enum: ORDER_SOURCES }).notNull(),
    paymentMethod: text('payment_method', { enum: PAYMENT_METHODS }).notNull(),
    paymentStatus: text('payment_status', { enum: PAYMENT_STATUSES }).notNull().default('unpaid'),
    paidAt: ts('paid_at'),

    // Контакт — снимок на момент заказа. Телефон обязателен: по нему оператор подтверждает заказ.
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),

    // Адрес — снимок (адрес в профиле может измениться)
    addressId: integer('address_id').references(() => addresses.id, { onDelete: 'set null' }),
    addressLine: text('address_line'),
    entrance: text('entrance'),
    floor: text('floor'),
    apartment: text('apartment'),
    landmark: text('landmark'),
    lat: real('lat'),
    lng: real('lng'),
    deliveryZoneId: integer('delivery_zone_id').references(() => deliveryZones.id, {
      onDelete: 'set null',
    }),

    comment: text('comment'),
    /** Сдача с какой купюры (для cash). */
    changeFrom: integer('change_from'),

    // Суммы, so'm
    subtotal: integer('subtotal').notNull(),
    deliveryFee: integer('delivery_fee').notNull().default(0),
    /** Доставка по договорённости — сумма согласуется по звонку и в total не входит. */
    deliveryFeeNegotiable: bool('delivery_fee_negotiable').notNull().default(false),
    /** Снимок названия зоны на момент заказа. */
    deliveryZoneName: text('delivery_zone_name'),
    discountTotal: integer('discount_total').notNull().default(0),
    total: integer('total').notNull(),
    itemsCount: integer('items_count').notNull(),

    /** Кто из операторов подтвердил заказ по телефону. */
    confirmedBy: integer('confirmed_by').references(() => staffMembers.id, { onDelete: 'set null' }),
    courierId: integer('courier_id').references(() => staffMembers.id, { onDelete: 'set null' }),
    scheduledFor: ts('scheduled_for'), // «ко времени», null = как можно скорее
    estimatedReadyAt: ts('estimated_ready_at'),
    cancelReason: text('cancel_reason'),

    // Отметки по этапам — для статистики (время до подтверждения, готовки, доставки)
    confirmedAt: ts('confirmed_at'), // new → preparing
    readyAt: ts('ready_at'),
    deliveringAt: ts('delivering_at'),
    completedAt: ts('completed_at'),
    cancelledAt: ts('cancelled_at'),

    /** Сообщение со статусом заказа в личке клиента (редактируется при смене статуса). */
    customerMessageId: integer('customer_message_id'),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('orders_daily_number_uq').on(t.locationId, t.businessDate, t.dailyNumber),
    index('orders_status_idx').on(t.locationId, t.status, t.createdAt), // экраны кухни/оператора
    index('orders_updated_idx').on(t.locationId, t.updatedAt), // polling ?since=
    index('orders_user_idx').on(t.userId, t.createdAt), // «Mening buyurtmalarim»
    index('orders_business_date_idx').on(t.businessDate, t.status), // статистика
    index('orders_courier_idx').on(t.courierId, t.status),
    check('orders_total_chk', sql`${t.total} >= 0 AND ${t.subtotal} >= 0`),
    check(
      'orders_phone_chk',
      sql`length(${t.customerPhone}) = 13 AND ${t.customerPhone} GLOB '+998[0-9]*'`,
    ),
    check(
      'orders_delivery_addr_chk',
      sql`${t.type} <> 'delivery' OR ${t.addressLine} IS NOT NULL`,
    ),
  ],
);

export const orderItems = sqliteTable(
  'order_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    menuItemId: integer('menu_item_id').references(() => menuItems.id, { onDelete: 'set null' }),
    name: i18n('name').notNull(), // снимок
    unitPrice: integer('unit_price').notNull(), // цена блюда без модификаторов
    modifiersTotal: integer('modifiers_total').notNull().default(0), // модификаторы на 1 шт.
    quantity: integer('quantity').notNull(),
    lineTotal: integer('line_total').notNull(), // (unitPrice + modifiersTotal) * quantity
    comment: text('comment'), // «piyozsiz»
  },
  (t) => [
    index('order_items_order_idx').on(t.orderId),
    index('order_items_menu_item_idx').on(t.menuItemId), // топ блюд в статистике
    check('order_items_qty_chk', sql`${t.quantity} > 0`),
  ],
);

export const orderItemModifiers = sqliteTable(
  'order_item_modifiers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderItemId: integer('order_item_id')
      .notNull()
      .references(() => orderItems.id, { onDelete: 'cascade' }),
    modifierId: integer('modifier_id').references(() => modifiers.id, { onDelete: 'set null' }),
    groupName: i18n('group_name').notNull(), // снимок
    name: i18n('name').notNull(), // снимок
    priceDelta: integer('price_delta').notNull().default(0),
    quantity: integer('quantity').notNull().default(1),
  },
  (t) => [index('oim_order_item_idx').on(t.orderItemId)],
);

export const orderStatusHistory = sqliteTable(
  'order_status_history',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status', { enum: ORDER_STATUSES }),
    toStatus: text('to_status', { enum: ORDER_STATUSES }).notNull(),
    actorType: text('actor_type', { enum: STATUS_ACTOR_TYPES }).notNull(),
    staffId: integer('staff_id').references(() => staffMembers.id, { onDelete: 'set null' }),
    via: text('via', { enum: STATUS_CHANGE_VIA }).notNull(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('osh_order_idx').on(t.orderId, t.createdAt)],
);

/**
 * Отправленные сотрудникам TG-сообщения о заказе (в orders-чат или в личку каждому оператору).
 * Нужны, чтобы при смене статуса отредактировать ВСЕ копии: убрать кнопки, дописать
 * «✅ Tasdiqladi: Aziz, 12:41» — и второй оператор не подтвердил заказ повторно.
 */
export const orderNotifications = sqliteTable(
  'order_notifications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    chatId: integer('chat_id').notNull(),
    messageId: integer('message_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('order_notifications_order_idx').on(t.orderId),
    uniqueIndex('order_notifications_msg_uq').on(t.chatId, t.messageId),
  ],
);

// ─── Служебные ──────────────────────────────────────────────────────────────

/** Атомарная дневная нумерация: INSERT ... ON CONFLICT DO UPDATE SET last_number = last_number + 1 RETURNING. */
export const dailyCounters = sqliteTable(
  'daily_counters',
  {
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    businessDate: text('business_date').notNull(),
    lastNumber: integer('last_number').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.locationId, t.businessDate] })],
);

/**
 * Настройки key → JSON (типы ключей — SettingsMap в @shedevr/shared):
 *   'cafe.name', 'payment.card' { number, holder, bank? }, 'payment.methods'.
 * Секреты (токен бота, JWT) — только в Workers Secrets, не здесь.
 */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).$type<unknown>().notNull(),
  updatedBy: integer('updated_by').references(() => staffMembers.id, { onDelete: 'set null' }),
  updatedAt: updatedAt(),
});

/** Дедупликация вебхуков Telegram (Telegram повторяет update при таймауте). Чистится кроном. */
export const telegramUpdates = sqliteTable('telegram_updates', {
  updateId: integer('update_id').primaryKey(),
  receivedAt: createdAt(),
});

// ─── Relations (для db.query.*) ─────────────────────────────────────────────

export const locationsRelations = relations(locations, ({ many }) => ({
  workingHours: many(workingHours),
  deliveryZones: many(deliveryZones),
  orders: many(orders),
}));

export const workingHoursRelations = relations(workingHours, ({ one }) => ({
  location: one(locations, { fields: [workingHours.locationId], references: [locations.id] }),
}));

export const deliveryZonesRelations = relations(deliveryZones, ({ one }) => ({
  location: one(locations, { fields: [deliveryZones.locationId], references: [locations.id] }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  items: many(menuItems),
}));

export const menuItemsRelations = relations(menuItems, ({ one, many }) => ({
  category: one(categories, { fields: [menuItems.categoryId], references: [categories.id] }),
  modifierGroups: many(menuItemModifierGroups),
}));

export const modifierGroupsRelations = relations(modifierGroups, ({ many }) => ({
  modifiers: many(modifiers),
  menuItems: many(menuItemModifierGroups),
}));

export const modifiersRelations = relations(modifiers, ({ one }) => ({
  group: one(modifierGroups, { fields: [modifiers.groupId], references: [modifierGroups.id] }),
}));

export const menuItemModifierGroupsRelations = relations(menuItemModifierGroups, ({ one }) => ({
  menuItem: one(menuItems, {
    fields: [menuItemModifierGroups.menuItemId],
    references: [menuItems.id],
  }),
  group: one(modifierGroups, {
    fields: [menuItemModifierGroups.groupId],
    references: [modifierGroups.id],
  }),
}));

export const usersRelations = relations(users, ({ many }) => ({
  addresses: many(addresses),
  orders: many(orders),
}));

export const addressesRelations = relations(addresses, ({ one }) => ({
  user: one(users, { fields: [addresses.userId], references: [users.id] }),
}));

export const staffMembersRelations = relations(staffMembers, ({ one }) => ({
  user: one(users, { fields: [staffMembers.userId], references: [users.id] }),
  location: one(locations, { fields: [staffMembers.locationId], references: [locations.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  location: one(locations, { fields: [orders.locationId], references: [locations.id] }),
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  confirmer: one(staffMembers, {
    fields: [orders.confirmedBy],
    references: [staffMembers.id],
    relationName: 'order_confirmer',
  }),
  courier: one(staffMembers, {
    fields: [orders.courierId],
    references: [staffMembers.id],
    relationName: 'order_courier',
  }),
  deliveryZone: one(deliveryZones, {
    fields: [orders.deliveryZoneId],
    references: [deliveryZones.id],
  }),
  items: many(orderItems),
  history: many(orderStatusHistory),
  notifications: many(orderNotifications),
}));

export const orderItemsRelations = relations(orderItems, ({ one, many }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  menuItem: one(menuItems, { fields: [orderItems.menuItemId], references: [menuItems.id] }),
  modifiers: many(orderItemModifiers),
}));

export const orderItemModifiersRelations = relations(orderItemModifiers, ({ one }) => ({
  orderItem: one(orderItems, {
    fields: [orderItemModifiers.orderItemId],
    references: [orderItems.id],
  }),
}));

export const orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(orders, { fields: [orderStatusHistory.orderId], references: [orders.id] }),
  staff: one(staffMembers, { fields: [orderStatusHistory.staffId], references: [staffMembers.id] }),
}));

export const orderNotificationsRelations = relations(orderNotifications, ({ one }) => ({
  order: one(orders, { fields: [orderNotifications.orderId], references: [orders.id] }),
}));
