import { and, asc, eq, inArray } from 'drizzle-orm';
import type {
  CategoryDto,
  MenuItemDto,
  ModifierGroupDto,
  PaymentMethod,
  SettingsMap,
  SettingsKey,
  StoreInfoDto,
} from '@shedevr/shared';
import type { Db } from '../db/client';
import {
  categories,
  deliveryZones,
  locations,
  menuItemModifierGroups,
  menuItems,
  modifierGroups,
  modifiers,
  settings,
  workingHours,
} from '../db/schema';
import { isOpenAt, tashkentNow } from '../lib/time';
import { ApiError } from '../lib/errors';

export async function getSettings<K extends SettingsKey>(
  db: Db,
  keys: K[],
): Promise<Partial<Pick<SettingsMap, K>>> {
  const rows = await db.select().from(settings).where(inArray(settings.key, keys));
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<Pick<SettingsMap, K>>;
}

/** Пока филиал один — берём первый активный. */
export async function getMainLocation(db: Db) {
  const loc = await db.query.locations.findFirst({
    where: eq(locations.isActive, true),
    orderBy: asc(locations.id),
  });
  if (!loc) throw new ApiError(503, 'no_location', 'No active location configured');
  return loc;
}

export async function loadStoreInfo(db: Db): Promise<StoreInfoDto> {
  const loc = await getMainLocation(db);
  const [hours, zones, cfg] = await Promise.all([
    db.select().from(workingHours).where(eq(workingHours.locationId, loc.id)),
    db
      .select()
      .from(deliveryZones)
      .where(and(eq(deliveryZones.locationId, loc.id), eq(deliveryZones.isActive, true)))
      .orderBy(asc(deliveryZones.priority)),
    getSettings(db, ['cafe.name', 'payment.card', 'payment.methods']),
  ]);

  const isOpen = isOpenAt(hours, tashkentNow());
  const methods: PaymentMethod[] = cfg['payment.methods'] ?? ['cash'];

  return {
    cafeName: cfg['cafe.name'] ?? loc.name.uz,
    location: {
      id: loc.id,
      name: loc.name,
      address: loc.address,
      phone: loc.phone,
      lat: loc.lat,
      lng: loc.lng,
      deliveryEnabled: loc.deliveryEnabled && zones.length > 0,
      pickupEnabled: loc.pickupEnabled,
      pickupEtaMinutes: loc.pickupEtaMinutes,
      minOrderAmount: loc.minOrderAmount,
    },
    isOpen,
    acceptingOrders: isOpen && loc.isAcceptingOrders,
    workingHours: hours
      .map((h) => ({ weekday: h.weekday, opensAt: h.opensAt, closesAt: h.closesAt, isClosed: h.isClosed }))
      .sort((a, b) => a.weekday - b.weekday),
    deliveryZones: zones.map((z) => ({
      id: z.id,
      name: z.name,
      deliveryFee: z.deliveryFee,
      minOrderAmount: z.minOrderAmount,
      freeDeliveryFrom: z.freeDeliveryFrom,
      etaMinutes: z.etaMinutes,
      feeNegotiable: z.feeNegotiable,
      note: z.note,
    })),
    paymentMethods: methods,
    card: methods.includes('card_transfer') ? (cfg['payment.card'] ?? null) : null,
  };
}

/** Публичное меню: только активные категории/блюда; стоп-лист отдаётся флагом isAvailable. */
export async function loadMenu(db: Db, mediaBase: string): Promise<CategoryDto[]> {
  const [cats, items, links, groups, mods] = await Promise.all([
    db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder), asc(categories.id)),
    db.select().from(menuItems).where(eq(menuItems.isActive, true)).orderBy(asc(menuItems.sortOrder), asc(menuItems.id)),
    db.select().from(menuItemModifierGroups).orderBy(asc(menuItemModifierGroups.sortOrder)),
    db.select().from(modifierGroups),
    db.select().from(modifiers).orderBy(asc(modifiers.sortOrder), asc(modifiers.id)),
  ]);

  const url = (key: string | null) => (key ? `${mediaBase}/${key}` : null);
  // Блюдо без своего фото показывает фото категории
  const categoryImage = new Map(cats.map((c) => [c.id, c.imageKey]));
  const modsByGroup = Map.groupBy(mods, (m) => m.groupId);
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const linksByItem = Map.groupBy(links, (l) => l.menuItemId);

  const toItem = (it: (typeof items)[number]): MenuItemDto => ({
    id: it.id,
    slug: it.slug,
    categoryId: it.categoryId,
    name: it.name,
    description: it.description,
    price: it.price,
    oldPrice: it.oldPrice,
    imageUrl: url(it.imageKey ?? categoryImage.get(it.categoryId) ?? null),
    weightGrams: it.weightGrams,
    tags: it.tags,
    isAvailable: it.isAvailable && (it.stockQty === null || it.stockQty > 0),
    modifierGroups: (linksByItem.get(it.id) ?? []).flatMap((l): ModifierGroupDto[] => {
      const g = groupById.get(l.groupId);
      if (!g) return [];
      return [
        {
          id: g.id,
          name: g.name,
          selection: g.selection,
          minSelect: l.minSelectOverride ?? g.minSelect,
          maxSelect: g.selection === 'single' ? 1 : (l.maxSelectOverride ?? g.maxSelect),
          modifiers: (modsByGroup.get(g.id) ?? []).map((m) => ({
            id: m.id,
            name: m.name,
            priceDelta: m.priceDelta,
            isDefault: m.isDefault,
            maxQuantity: m.maxQuantity,
            isAvailable: m.isAvailable,
          })),
        },
      ];
    }),
  });

  const itemsByCat = Map.groupBy(items, (i) => i.categoryId);
  return cats
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      icon: c.icon,
      imageUrl: url(c.imageKey),
      items: (itemsByCat.get(c.id) ?? []).map(toItem),
    }))
    .filter((c) => c.items.length > 0);
}
