/**
 * Создание заказа. Цены и состав пересчитываются на сервере — клиенту не доверяем.
 * Заказ создаётся в статусе `new` и ждёт звонка оператора (уведомление в бот — модуль бота, шаг 4).
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import {
  calcLineTotal,
  normalizeUzPhone,
  type CreateOrderInput,
  type LocalizedText,
  type OrderDto,
  type OrderSource,
  type SettingsMap,
} from '@shedevr/shared';
import type { Db } from '../db/client';
import {
  dailyCounters,
  deliveryZones,
  menuItemModifierGroups,
  menuItems,
  modifierGroups,
  modifiers,
  orderItemModifiers,
  orderItems,
  orderStatusHistory,
  orders,
  users,
  workingHours,
} from '../db/schema';
import { ApiError, badRequest } from '../lib/errors';
import { distanceMeters, isOpenAt, tashkentNow } from '../lib/time';
import { getMainLocation, getSettings } from './menu';

export type OrderRow = typeof orders.$inferSelect;

function newPublicId(): string {
  // 16 символов base32 без похожих букв — ~80 бит, не угадать
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

interface PricedLine {
  menuItemId: number;
  name: LocalizedText;
  unitPrice: number;
  quantity: number;
  modifiersTotal: number;
  lineTotal: number;
  comment: string | null;
  modifiers: { modifierId: number; groupName: LocalizedText; name: LocalizedText; priceDelta: number; quantity: number }[];
}

/** Проверка состава и расчёт цен по актуальному меню. */
async function priceItems(db: Db, input: CreateOrderInput['items']): Promise<PricedLine[]> {
  const itemIds = [...new Set(input.map((i) => i.menuItemId))];
  const modIds = [...new Set(input.flatMap((i) => i.modifiers.map((m) => m.modifierId)))];

  const [items, links, mods] = await Promise.all([
    db.select().from(menuItems).where(inArray(menuItems.id, itemIds)),
    db.select().from(menuItemModifierGroups).where(inArray(menuItemModifierGroups.menuItemId, itemIds)),
    modIds.length ? db.select().from(modifiers).where(inArray(modifiers.id, modIds)) : Promise.resolve([]),
  ]);
  const groupIds = [...new Set(links.map((l) => l.groupId))];
  const groups = groupIds.length
    ? await db.select().from(modifierGroups).where(inArray(modifierGroups.id, groupIds))
    : [];
  // Обязательные группы надо проверить, даже если клиент ничего из них не прислал
  const allGroupMods = groupIds.length
    ? await db.select().from(modifiers).where(inArray(modifiers.groupId, groupIds)).orderBy(asc(modifiers.id))
    : [];

  const itemById = new Map(items.map((i) => [i.id, i]));
  const modById = new Map([...allGroupMods, ...mods].map((m) => [m.id, m]));
  const groupById = new Map(groups.map((g) => [g.id, g]));

  return input.map((line) => {
    const item = itemById.get(line.menuItemId);
    if (!item || !item.isActive) throw badRequest('item_unavailable', `Item ${line.menuItemId} not found`);
    if (!item.isAvailable || (item.stockQty !== null && item.stockQty < line.quantity)) {
      throw new ApiError(409, 'item_unavailable', `Item ${item.slug} is in stop-list`);
    }

    const itemLinks = links.filter((l) => l.menuItemId === item.id);
    const allowedGroupIds = new Set(itemLinks.map((l) => l.groupId));
    const countByGroup = new Map<number, number>();
    const seen = new Set<number>();

    const chosen = line.modifiers.map((sel) => {
      const mod = modById.get(sel.modifierId);
      if (!mod || !allowedGroupIds.has(mod.groupId)) {
        throw badRequest('modifier_invalid', `Modifier ${sel.modifierId} is not available for this item`);
      }
      if (seen.has(mod.id)) throw badRequest('modifier_invalid', 'Duplicate modifier');
      seen.add(mod.id);
      if (!mod.isAvailable) throw new ApiError(409, 'modifier_unavailable', `Modifier ${mod.id} is in stop-list`);
      if (sel.quantity < 1 || sel.quantity > mod.maxQuantity) {
        throw badRequest('modifier_invalid', `Modifier ${mod.id} quantity out of range`);
      }
      countByGroup.set(mod.groupId, (countByGroup.get(mod.groupId) ?? 0) + 1);
      const group = groupById.get(mod.groupId)!;
      return { modifierId: mod.id, groupName: group.name, name: mod.name, priceDelta: mod.priceDelta, quantity: sel.quantity };
    });

    for (const l of itemLinks) {
      const g = groupById.get(l.groupId);
      if (!g) continue;
      const min = l.minSelectOverride ?? g.minSelect;
      const max = g.selection === 'single' ? 1 : (l.maxSelectOverride ?? g.maxSelect);
      const n = countByGroup.get(g.id) ?? 0;
      if (n < min || (max !== null && n > max)) {
        throw badRequest('modifier_required', `Group "${g.name.uz}" needs ${min}..${max ?? '∞'} options`);
      }
    }

    const { modifiersTotal, lineTotal } = calcLineTotal(item.price, chosen, line.quantity);
    return {
      menuItemId: item.id,
      name: item.name,
      unitPrice: item.price,
      quantity: line.quantity,
      modifiersTotal,
      lineTotal,
      comment: line.comment?.trim() || null,
      modifiers: chosen,
    };
  });
}

export async function createOrder(
  db: Db,
  input: CreateOrderInput,
  ctx: { userId: number; source: OrderSource; idempotencyKey: string | null },
): Promise<OrderRow> {
  if (ctx.idempotencyKey) {
    const existing = await db.query.orders.findFirst({ where: eq(orders.idempotencyKey, ctx.idempotencyKey) });
    if (existing) {
      if (existing.userId !== ctx.userId) throw badRequest('idempotency_conflict');
      return existing;
    }
  }

  const phone = normalizeUzPhone(input.phone);
  if (!phone) throw badRequest('phone_invalid', 'Phone must be +998XXXXXXXXX');

  const loc = await getMainLocation(db);
  const hours = await db.select().from(workingHours).where(eq(workingHours.locationId, loc.id));
  const now = tashkentNow();
  if (!loc.isAcceptingOrders || !isOpenAt(hours, now)) {
    throw new ApiError(409, 'store_closed', 'We are closed now');
  }

  const cfg = await getSettings(db, ['payment.methods']);
  if (!(cfg['payment.methods'] ?? ['cash']).includes(input.paymentMethod)) {
    throw badRequest('payment_method_unavailable');
  }

  const lines = await priceItems(db, input.items);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const itemsCount = lines.reduce((s, l) => s + l.quantity, 0);
  // Только бесплатные позиции (чай) — это не заказ
  if (subtotal <= 0) throw badRequest('empty_order', 'Order total must be positive');

  // Доставка: зона, выбранная клиентом; иначе — по координатам; иначе — единственная/основная
  let deliveryFee = 0;
  let feeNegotiable = false;
  let zoneId: number | null = null;
  let zoneName: string | null = null;
  let minOrder = loc.minOrderAmount;
  if (input.type === 'delivery') {
    if (!loc.deliveryEnabled) throw badRequest('delivery_unavailable');
    if (!input.address?.addressLine.trim()) throw badRequest('address_required');
    const zones = await db
      .select()
      .from(deliveryZones)
      .where(and(eq(deliveryZones.locationId, loc.id), eq(deliveryZones.isActive, true)))
      .orderBy(asc(deliveryZones.priority));
    const { lat, lng } = input.address;
    if (input.deliveryZoneId === undefined && zones.length > 1 && zones.some((z) => z.type === 'manual')) {
      throw badRequest('delivery_zone_required');
    }
    const zone = input.deliveryZoneId !== undefined
      ? zones.find((z) => z.id === input.deliveryZoneId)
      : lat !== undefined && lng !== undefined && loc.lat !== null && loc.lng !== null
        ? zones.find(
            (z) => z.type === 'radius' && z.radiusMeters !== null && distanceMeters(loc.lat!, loc.lng!, lat, lng) <= z.radiusMeters,
          )
        : zones[0];
    if (!zone) throw new ApiError(409, 'out_of_delivery_zone', 'Address is outside delivery zones');
    zoneId = zone.id;
    zoneName = zone.name;
    minOrder = Math.max(minOrder, zone.minOrderAmount);
    feeNegotiable = zone.feeNegotiable;
    deliveryFee =
      feeNegotiable || (zone.freeDeliveryFrom !== null && subtotal >= zone.freeDeliveryFrom) ? 0 : zone.deliveryFee;
  } else if (!loc.pickupEnabled) {
    throw badRequest('pickup_unavailable');
  }
  if (subtotal < minOrder) throw new ApiError(409, 'min_order', `Minimum order is ${minOrder}`);

  // Дневной номер — атомарно
  const [counter] = await db
    .insert(dailyCounters)
    .values({ locationId: loc.id, businessDate: now.date, lastNumber: 1 })
    .onConflictDoUpdate({
      target: [dailyCounters.locationId, dailyCounters.businessDate],
      set: { lastNumber: sql`${dailyCounters.lastNumber} + 1` },
    })
    .returning();

  const addr = input.type === 'delivery' ? input.address : undefined;
  const [order] = await db
    .insert(orders)
    .values({
      publicId: newPublicId(),
      dailyNumber: counter!.lastNumber,
      businessDate: now.date,
      locationId: loc.id,
      userId: ctx.userId,
      idempotencyKey: ctx.idempotencyKey,
      type: input.type,
      status: 'new',
      source: ctx.source,
      paymentMethod: input.paymentMethod,
      customerName: input.customerName.trim(),
      customerPhone: phone,
      addressLine: addr?.addressLine.trim() ?? null,
      entrance: addr?.entrance?.trim() || null,
      floor: addr?.floor?.trim() || null,
      apartment: addr?.apartment?.trim() || null,
      landmark: addr?.landmark?.trim() || null,
      lat: addr?.lat ?? null,
      lng: addr?.lng ?? null,
      deliveryZoneId: zoneId,
      deliveryZoneName: zoneName,
      deliveryFeeNegotiable: feeNegotiable,
      comment: input.comment?.trim() || null,
      changeFrom: input.paymentMethod === 'cash' ? (input.changeFrom ?? null) : null,
      subtotal,
      deliveryFee,
      total: subtotal + deliveryFee,
      itemsCount,
      estimatedReadyAt: null,
    })
    .returning();

  try {
    for (const l of lines) {
      const [oi] = await db
        .insert(orderItems)
        .values({
          orderId: order!.id,
          menuItemId: l.menuItemId,
          name: l.name,
          unitPrice: l.unitPrice,
          modifiersTotal: l.modifiersTotal,
          quantity: l.quantity,
          lineTotal: l.lineTotal,
          comment: l.comment,
        })
        .returning({ id: orderItems.id });
      if (l.modifiers.length) {
        await db.insert(orderItemModifiers).values(l.modifiers.map((m) => ({ ...m, orderItemId: oi!.id })));
      }
    }
    await db.batch([
      db.insert(orderStatusHistory).values({
        orderId: order!.id,
        fromStatus: null,
        toStatus: 'new',
        actorType: 'customer',
        via: 'storefront',
      }),
      // Запоминаем имя и телефон для следующего заказа
      db
        .update(users)
        .set({ phone, updatedAt: new Date() })
        .where(and(eq(users.id, ctx.userId), sql`${users.phone} IS NOT ${phone}`)),
    ]);
  } catch (e) {
    // D1 без интерактивных транзакций: откатываем вручную (позиции удалятся каскадом)
    await db.delete(orders).where(eq(orders.id, order!.id));
    throw e;
  }

  return order!;
}

type ItemWithMods = typeof orderItems.$inferSelect & { modifiers: (typeof orderItemModifiers.$inferSelect)[] };

function toOrderDto(
  order: OrderRow,
  items: ItemWithMods[],
  card: SettingsMap['payment.card'] | null,
  storePhone: string | null,
): OrderDto {
  const sec = (d: Date | null) => (d ? Math.floor(d.getTime() / 1000) : null);
  const showCard = order.paymentMethod === 'card_transfer' && order.paymentStatus === 'unpaid' && order.status !== 'cancelled';
  return {
    publicId: order.publicId,
    dailyNumber: order.dailyNumber,
    status: order.status,
    type: order.type,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    addressLine: order.addressLine,
    entrance: order.entrance,
    floor: order.floor,
    apartment: order.apartment,
    landmark: order.landmark,
    comment: order.comment,
    changeFrom: order.changeFrom,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    deliveryFeeNegotiable: order.deliveryFeeNegotiable,
    deliveryZoneName: order.deliveryZoneName,
    discountTotal: order.discountTotal,
    total: order.total,
    items: items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      modifiersTotal: i.modifiersTotal,
      lineTotal: i.lineTotal,
      comment: i.comment,
      modifiers: i.modifiers.map((m) => ({ name: m.name, quantity: m.quantity, priceDelta: m.priceDelta })),
    })),
    cancelReason: order.cancelReason,
    createdAt: sec(order.createdAt)!,
    confirmedAt: sec(order.confirmedAt),
    readyAt: sec(order.readyAt),
    deliveringAt: sec(order.deliveringAt),
    completedAt: sec(order.completedAt),
    cancelledAt: sec(order.cancelledAt),
    card: showCard ? card : null,
    storePhone,
  };
}

/** Несколько заказов за 3 запроса (позиции всех заказов — одним запросом). */
export async function loadOrderDtos(db: Db, list: OrderRow[]): Promise<OrderDto[]> {
  if (!list.length) return [];
  const [items, cfg, loc] = await Promise.all([
    db.query.orderItems.findMany({
      where: inArray(
        orderItems.orderId,
        list.map((o) => o.id),
      ),
      with: { modifiers: true },
      orderBy: asc(orderItems.id),
    }),
    getSettings(db, ['payment.card']),
    getMainLocation(db),
  ]);
  const byOrder = Map.groupBy(items, (i) => i.orderId);
  return list.map((o) => toOrderDto(o, byOrder.get(o.id) ?? [], cfg['payment.card'] ?? null, loc.phone));
}

export async function loadOrderDto(db: Db, order: OrderRow): Promise<OrderDto> {
  return (await loadOrderDtos(db, [order]))[0]!;
}
