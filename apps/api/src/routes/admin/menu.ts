/**
 * /api/admin/menu — редактор меню (только admin/owner).
 *   GET    /                        всё меню, включая скрытое, + группы модификаторов
 *   POST   /categories              PATCH /categories/:id    DELETE /categories/:id (только пустую)
 *   POST   /items                   PATCH /items/:id         DELETE /items/:id
 *   POST   /groups                  PATCH /groups/:id        DELETE /groups/:id
 *   POST   /upload                  multipart file → R2 (фото уже сжато в браузере)
 *
 * Названия хранятся как { uz } (LocalizedText). Слаги генерируются из названия.
 */
import { Hono } from 'hono';
import { asc, count, eq, inArray, ne, and } from 'drizzle-orm';
import { z } from 'zod';
import type { AdminCategory, AdminMenuResponse, AdminModifierGroup, UploadResponse } from '@shedevr/shared';
import type { Db } from '../../db/client';
import { categories, menuItemModifierGroups, menuItems, modifierGroups, modifiers } from '../../db/schema';
import type { AppEnv } from '../../env';
import { ApiError, badRequest, notFound } from '../../lib/errors';
import { validate } from '../../lib/validate';
import { getStaff } from '../../middleware/auth';

const route = new Hono<AppEnv>();

const mediaBase = (url: string) => `${new URL(url).origin}/media`;

// ─── Слаги ───────────────────────────────────────────────────────────────────

const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};

function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .split('')
    .map((ch) => CYR[ch] ?? ch)
    .join('')
    .replace(/['ʻʼ‘’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || 'item';
}

async function uniqueSlug(db: Db, table: typeof categories | typeof menuItems, name: string, exceptId?: number) {
  const base = slugify(name);
  for (let i = 1; i < 100; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const where = exceptId ? and(eq(table.slug, slug), ne(table.id, exceptId)) : eq(table.slug, slug);
    const [hit] = await db.select({ id: table.id }).from(table).where(where).limit(1);
    if (!hit) return slug;
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

// ─── Чтение ─────────────────────────────────────────────────────────────────

async function loadAdminMenu(db: Db, base: string): Promise<AdminMenuResponse> {
  const [cats, items, links, groups, mods] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
    db.select().from(menuItems).orderBy(asc(menuItems.sortOrder), asc(menuItems.id)),
    db.select().from(menuItemModifierGroups).orderBy(asc(menuItemModifierGroups.sortOrder)),
    db.select().from(modifierGroups).orderBy(asc(modifierGroups.sortOrder), asc(modifierGroups.id)),
    db.select().from(modifiers).orderBy(asc(modifiers.sortOrder), asc(modifiers.id)),
  ]);
  const url = (k: string | null) => (k ? `${base}/${k}` : null);
  const linksByItem = Map.groupBy(links, (l) => l.menuItemId);
  const linksByGroup = Map.groupBy(links, (l) => l.groupId);
  const modsByGroup = Map.groupBy(mods, (m) => m.groupId);
  const itemsByCat = Map.groupBy(items, (i) => i.categoryId);

  const result: AdminCategory[] = cats.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name.uz,
    icon: c.icon,
    imageKey: c.imageKey,
    imageUrl: url(c.imageKey),
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    items: (itemsByCat.get(c.id) ?? []).map((it) => ({
      id: it.id,
      categoryId: it.categoryId,
      slug: it.slug,
      name: it.name.uz,
      description: it.description?.uz ?? null,
      price: it.price,
      oldPrice: it.oldPrice,
      imageKey: it.imageKey,
      imageUrl: url(it.imageKey),
      weightGrams: it.weightGrams,
      tags: it.tags,
      sortOrder: it.sortOrder,
      isActive: it.isActive,
      isAvailable: it.isAvailable,
      groupIds: (linksByItem.get(it.id) ?? []).map((l) => l.groupId),
    })),
  }));

  return {
    categories: result,
    groups: groups.map(
      (g): AdminModifierGroup => ({
        id: g.id,
        name: g.name.uz,
        internalName: g.internalName,
        required: g.minSelect > 0,
        multiple: g.selection === 'multiple',
        maxSelect: g.maxSelect,
        modifiers: (modsByGroup.get(g.id) ?? []).map((m) => ({
          id: m.id,
          name: m.name.uz,
          priceDelta: m.priceDelta,
          isDefault: m.isDefault,
          isAvailable: m.isAvailable,
        })),
        usedBy: linksByGroup.get(g.id)?.length ?? 0,
      }),
    ),
    mediaBase: base,
  };
}

const respond = async (c: { get: (k: 'db') => Db; req: { url: string }; json: (v: unknown) => Response }) =>
  c.json(await loadAdminMenu(c.get('db'), mediaBase(c.req.url)));

route.get('/', (c) => respond(c));

// ─── Схемы ───────────────────────────────────────────────────────────────────

const name = z.string().trim().min(1).max(80);
const imageKey = z
  .string()
  .regex(/^(menu|demo)\/[a-zA-Z0-9/_.-]+$/)
  .max(200)
  .nullable()
  .optional();
const money = z.number().int().min(0).max(100_000_000);
const idParam = z.object({ id: z.coerce.number().int().positive() });

const categorySchema = z.object({
  name,
  icon: z.string().trim().max(8).nullable().optional(),
  imageKey,
  sortOrder: z.number().int().min(0).max(100000).optional(),
  isActive: z.boolean().optional(),
});

const itemSchema = z.object({
  categoryId: z.number().int().positive(),
  name,
  description: z.string().trim().max(400).nullable().optional(),
  price: money,
  oldPrice: money.nullable().optional(),
  imageKey,
  weightGrams: z.number().int().min(0).max(100000).nullable().optional(),
  tags: z.array(z.string().max(20)).max(10).optional(),
  sortOrder: z.number().int().min(0).max(100000).optional(),
  isActive: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  groupIds: z.array(z.number().int().positive()).max(20).optional(),
});

const groupSchema = z.object({
  name,
  internalName: z.string().trim().max(120).nullable().optional(),
  required: z.boolean(),
  multiple: z.boolean(),
  maxSelect: z.number().int().min(1).max(50).nullable().optional(),
  modifiers: z
    .array(
      z.object({
        id: z.number().int().positive().optional(),
        name,
        priceDelta: z.number().int().min(-100_000_000).max(100_000_000),
        isDefault: z.boolean().optional(),
        isAvailable: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(50),
});

const emptyToNull = (s: string | null | undefined) => (s === undefined ? undefined : s?.trim() ? s.trim() : null);

// ─── Категории ──────────────────────────────────────────────────────────────

async function ensureCategory(db: Db, id: number) {
  const row = await db.query.categories.findFirst({ where: eq(categories.id, id) });
  if (!row) throw notFound('Category not found');
  return row;
}

route.post('/categories', validate('json', categorySchema), async (c) => {
  const db = c.get('db');
  const b = c.req.valid('json');
  const [max] = await db.select({ n: count() }).from(categories);
  await db.insert(categories).values({
    slug: await uniqueSlug(db, categories, b.name),
    name: { uz: b.name },
    icon: emptyToNull(b.icon) ?? null,
    imageKey: b.imageKey ?? null,
    sortOrder: b.sortOrder ?? ((max?.n ?? 0) + 1) * 10,
    isActive: b.isActive ?? true,
  });
  return respond(c);
});

route.patch('/categories/:id', validate('param', idParam), validate('json', categorySchema.partial()), async (c) => {
  const db = c.get('db');
  const { id } = c.req.valid('param');
  const cur = await ensureCategory(db, id);
  const b = c.req.valid('json');
  await db
    .update(categories)
    .set({
      ...(b.name !== undefined && b.name !== cur.name.uz
        ? { name: { uz: b.name }, slug: await uniqueSlug(db, categories, b.name, id) }
        : {}),
      ...(b.icon !== undefined ? { icon: emptyToNull(b.icon) } : {}),
      ...(b.imageKey !== undefined ? { imageKey: b.imageKey } : {}),
      ...(b.sortOrder !== undefined ? { sortOrder: b.sortOrder } : {}),
      ...(b.isActive !== undefined ? { isActive: b.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(categories.id, id));
  return respond(c);
});

route.delete('/categories/:id', validate('param', idParam), async (c) => {
  const db = c.get('db');
  const { id } = c.req.valid('param');
  await ensureCategory(db, id);
  const [n] = await db.select({ n: count() }).from(menuItems).where(eq(menuItems.categoryId, id));
  if ((n?.n ?? 0) > 0) throw new ApiError(409, 'category_not_empty', 'Move or delete items first');
  await db.delete(categories).where(eq(categories.id, id));
  return respond(c);
});

// ─── Блюда ───────────────────────────────────────────────────────────────────

async function setItemGroups(db: Db, itemId: number, groupIds: number[]) {
  const unique = [...new Set(groupIds)];
  if (unique.length) {
    const found = await db.select({ id: modifierGroups.id }).from(modifierGroups).where(inArray(modifierGroups.id, unique));
    if (found.length !== unique.length) throw badRequest('modifier_group_not_found');
  }
  await db.delete(menuItemModifierGroups).where(eq(menuItemModifierGroups.menuItemId, itemId));
  if (unique.length) {
    await db
      .insert(menuItemModifierGroups)
      .values(unique.map((groupId, i) => ({ menuItemId: itemId, groupId, sortOrder: (i + 1) * 10 })));
  }
}

route.post('/items', validate('json', itemSchema), async (c) => {
  const db = c.get('db');
  const b = c.req.valid('json');
  await ensureCategory(db, b.categoryId);
  const [max] = await db.select({ n: count() }).from(menuItems).where(eq(menuItems.categoryId, b.categoryId));
  const [row] = await db
    .insert(menuItems)
    .values({
      categoryId: b.categoryId,
      slug: await uniqueSlug(db, menuItems, b.name),
      name: { uz: b.name },
      description: b.description?.trim() ? { uz: b.description.trim() } : null,
      price: b.price,
      oldPrice: b.oldPrice ?? null,
      imageKey: b.imageKey ?? null,
      weightGrams: b.weightGrams ?? null,
      tags: b.tags ?? [],
      sortOrder: b.sortOrder ?? ((max?.n ?? 0) + 1) * 10,
      isActive: b.isActive ?? true,
      isAvailable: b.isAvailable ?? true,
    })
    .returning({ id: menuItems.id });
  if (b.groupIds?.length) await setItemGroups(db, row!.id, b.groupIds);
  return respond(c);
});

route.patch('/items/:id', validate('param', idParam), validate('json', itemSchema.partial()), async (c) => {
  const db = c.get('db');
  const { id } = c.req.valid('param');
  const cur = await db.query.menuItems.findFirst({ where: eq(menuItems.id, id) });
  if (!cur) throw notFound('Item not found');
  const b = c.req.valid('json');
  if (b.categoryId !== undefined) await ensureCategory(db, b.categoryId);
  const now = new Date();

  await db
    .update(menuItems)
    .set({
      ...(b.categoryId !== undefined ? { categoryId: b.categoryId } : {}),
      ...(b.name !== undefined && b.name !== cur.name.uz
        ? { name: { uz: b.name }, slug: await uniqueSlug(db, menuItems, b.name, id) }
        : {}),
      ...(b.description !== undefined ? { description: b.description?.trim() ? { uz: b.description.trim() } : null } : {}),
      ...(b.price !== undefined ? { price: b.price } : {}),
      ...(b.oldPrice !== undefined ? { oldPrice: b.oldPrice } : {}),
      ...(b.imageKey !== undefined ? { imageKey: b.imageKey } : {}),
      ...(b.weightGrams !== undefined ? { weightGrams: b.weightGrams } : {}),
      ...(b.tags !== undefined ? { tags: b.tags } : {}),
      ...(b.sortOrder !== undefined ? { sortOrder: b.sortOrder } : {}),
      ...(b.isActive !== undefined ? { isActive: b.isActive } : {}),
      ...(b.isAvailable !== undefined && b.isAvailable !== cur.isAvailable
        ? {
            isAvailable: b.isAvailable,
            stopListedAt: b.isAvailable ? null : now,
            stopListedBy: b.isAvailable ? null : getStaff(c).id,
          }
        : {}),
      updatedAt: now,
    })
    .where(eq(menuItems.id, id));
  if (b.groupIds !== undefined) await setItemGroups(db, id, b.groupIds);
  return respond(c);
});

route.delete('/items/:id', validate('param', idParam), async (c) => {
  const db = c.get('db');
  const { id } = c.req.valid('param');
  // В старых заказах сохранены снимки названий и цен (menu_item_id станет NULL)
  await db.delete(menuItems).where(eq(menuItems.id, id));
  return respond(c);
});

// ─── Группы модификаторов ───────────────────────────────────────────────────

function groupColumns(b: z.infer<typeof groupSchema>) {
  return {
    name: { uz: b.name },
    internalName: emptyToNull(b.internalName) ?? null,
    selection: b.multiple ? ('multiple' as const) : ('single' as const),
    minSelect: b.required ? 1 : 0,
    maxSelect: b.multiple ? (b.maxSelect ?? null) : 1,
  };
}

async function saveModifiers(db: Db, groupId: number, list: z.infer<typeof groupSchema>['modifiers'], single: boolean) {
  const existing = await db.select({ id: modifiers.id }).from(modifiers).where(eq(modifiers.groupId, groupId));
  const keep = new Set(list.filter((m) => m.id).map((m) => m.id!));
  const toDelete = existing.map((e) => e.id).filter((id) => !keep.has(id));
  if (toDelete.length) await db.delete(modifiers).where(inArray(modifiers.id, toDelete));
  let defaultSeen = false;
  for (const [i, m] of list.entries()) {
    // В группе «один из» по умолчанию может быть только один вариант
    const isDefault = Boolean(m.isDefault) && !(single && defaultSeen);
    if (isDefault) defaultSeen = true;
    const values = {
      name: { uz: m.name },
      priceDelta: m.priceDelta,
      isDefault,
      isAvailable: m.isAvailable ?? true,
      sortOrder: (i + 1) * 10,
      updatedAt: new Date(),
    };
    if (m.id && existing.some((e) => e.id === m.id)) {
      await db.update(modifiers).set(values).where(eq(modifiers.id, m.id));
    } else {
      await db.insert(modifiers).values({ ...values, groupId });
    }
  }
}

route.post('/groups', validate('json', groupSchema), async (c) => {
  const db = c.get('db');
  const b = c.req.valid('json');
  const [max] = await db.select({ n: count() }).from(modifierGroups);
  const [row] = await db
    .insert(modifierGroups)
    .values({ ...groupColumns(b), sortOrder: ((max?.n ?? 0) + 1) * 10 })
    .returning({ id: modifierGroups.id });
  await saveModifiers(db, row!.id, b.modifiers, !b.multiple);
  return respond(c);
});

route.patch('/groups/:id', validate('param', idParam), validate('json', groupSchema), async (c) => {
  const db = c.get('db');
  const { id } = c.req.valid('param');
  const b = c.req.valid('json');
  const cur = await db.query.modifierGroups.findFirst({ where: eq(modifierGroups.id, id) });
  if (!cur) throw notFound('Group not found');
  await db.update(modifierGroups).set({ ...groupColumns(b), updatedAt: new Date() }).where(eq(modifierGroups.id, id));
  await saveModifiers(db, id, b.modifiers, !b.multiple);
  return respond(c);
});

route.delete('/groups/:id', validate('param', idParam), async (c) => {
  const db = c.get('db');
  await db.delete(modifierGroups).where(eq(modifierGroups.id, c.req.valid('param').id));
  return respond(c);
});

// ─── Фото ────────────────────────────────────────────────────────────────────

const IMAGE_TYPES: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const MAX_UPLOAD = 5 * 1024 * 1024;

route.post('/upload', async (c) => {
  const form = await c.req.formData().catch(() => null);
  const file = form?.get('file') as unknown;
  if (!(file instanceof File)) throw badRequest('file_required');
  const ext = IMAGE_TYPES[file.type];
  if (!ext) throw badRequest('file_type', 'Only JPEG, PNG or WebP');
  if (file.size > MAX_UPLOAD) throw badRequest('file_too_large', 'Max 5 MB');

  // Ключ неизменяемый: новое фото = новый ключ (CDN кеширует /media навсегда)
  const key = `menu/u/${crypto.randomUUID()}.${ext}`;
  await c.env.MEDIA.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  return c.json({ key, url: `${mediaBase(c.req.url)}/${key}` } satisfies UploadResponse, 201);
});

export default route;
