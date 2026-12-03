/**
 * /api/admin/staff — управление сотрудниками по Telegram ID.
 *   GET    /       список
 *   POST   /       { telegramId, displayName?, role, locationId? }
 *   PATCH  /:id    { displayName?, role?, isActive?, locationId? }
 *   DELETE /:id
 *
 * Права (см. manageableRoles в @shedevr/shared):
 *   owner — любые роли; admin — только operator/kitchen/courier.
 *   Себе нельзя менять роль/доступ и удалять себя (только имя).
 *   Владельца из OWNER_TELEGRAM_ID нельзя понизить, отключить или удалить.
 */
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  STAFF_ROLES,
  STAFF_ROLE_ORDER,
  isValidTelegramId,
  manageableRoles,
  type StaffMemberDto,
  type StaffRole,
} from '@shedevr/shared';
import { staffMembers, users } from '../../db/schema';
import type { AppEnv, Env, StaffContext } from '../../env';
import { ApiError, notFound } from '../../lib/errors';
import { validate } from '../../lib/validate';
import { getStaff } from '../../middleware/auth';
import type { Db } from '../../db/client';

const staff = new Hono<AppEnv>();

const toSec = (d: Date | null | undefined) => (d ? Math.floor(d.getTime() / 1000) : null);

function ownerTelegramId(env: Env): number | null {
  const id = Number(env.OWNER_TELEGRAM_ID);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function loadStaff(db: Db, env: Env, where?: ReturnType<typeof eq>): Promise<StaffMemberDto[]> {
  const ownerTid = ownerTelegramId(env);
  const base = db
    .select({ s: staffMembers, u: users })
    .from(staffMembers)
    .leftJoin(users, eq(users.telegramId, staffMembers.telegramId));
  const rows = await (where ? base.where(where) : base);

  return rows
    .map(({ s, u }) => ({
      id: s.id,
      telegramId: s.telegramId,
      displayName: s.displayName,
      role: s.role,
      locationId: s.locationId,
      isActive: s.isActive,
      username: u?.username ?? null,
      photoUrl: u?.photoUrl ?? null,
      lastSeenAt: toSec(u?.lastSeenAt),
      hasLoggedIn: Boolean(u),
      canMessage: u?.canMessage ?? false,
      isProtected: s.telegramId === ownerTid,
      createdAt: toSec(s.createdAt)!,
    }))
    .sort(
      (a, b) =>
        Number(b.isActive) - Number(a.isActive) ||
        STAFF_ROLE_ORDER.indexOf(a.role) - STAFF_ROLE_ORDER.indexOf(b.role) ||
        a.displayName.localeCompare(b.displayName),
    );
}

function assertRoleAllowed(actor: StaffContext, role: StaffRole): void {
  if (!manageableRoles(actor.role).includes(role)) {
    throw new ApiError(403, 'role_not_allowed', `Role ${actor.role} cannot manage ${role}`);
  }
}

async function getTargetOrThrow(db: Db, id: number) {
  const target = await db.query.staffMembers.findFirst({ where: eq(staffMembers.id, id) });
  if (!target) throw notFound('Staff member not found');
  return target;
}

const idParam = z.object({ id: z.coerce.number().int().positive() });

staff.get('/', async (c) => {
  return c.json(await loadStaff(c.get('db'), c.env));
});

staff.post(
  '/',
  validate(
    'json',
    z.object({
      telegramId: z.number().int().refine(isValidTelegramId, 'invalid telegram id'),
      displayName: z.string().trim().max(64).optional(),
      role: z.enum(STAFF_ROLES),
      locationId: z.number().int().positive().nullable().optional(),
    }),
  ),
  async (c) => {
    const actor = getStaff(c);
    const body = c.req.valid('json');
    assertRoleAllowed(actor, body.role);

    const db = c.get('db');
    const exists = await db.query.staffMembers.findFirst({
      where: eq(staffMembers.telegramId, body.telegramId),
    });
    if (exists) throw new ApiError(409, 'staff_exists', 'This Telegram ID is already a staff member');

    // Если человек уже заходил в приложение — сразу привяжем профиль и возьмём имя оттуда
    const user = await db.query.users.findFirst({ where: eq(users.telegramId, body.telegramId) });
    const fallbackName =
      [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
      (user?.username ? `@${user.username}` : `ID ${body.telegramId}`);

    const [created] = await db
      .insert(staffMembers)
      .values({
        telegramId: body.telegramId,
        userId: user?.id ?? null,
        displayName: body.displayName || fallbackName,
        role: body.role,
        locationId: body.locationId ?? null,
        isActive: true,
        addedBy: actor.id,
      })
      .returning();

    const [dto] = await loadStaff(db, c.env, eq(staffMembers.id, created!.id));
    return c.json(dto, 201);
  },
);

staff.patch(
  '/:id',
  validate('param', idParam),
  validate(
    'json',
    z
      .object({
        displayName: z.string().trim().min(1).max(64).optional(),
        role: z.enum(STAFF_ROLES).optional(),
        isActive: z.boolean().optional(),
        locationId: z.number().int().positive().nullable().optional(),
      })
      .refine((b) => Object.keys(b).length > 0, 'empty update'),
  ),
  async (c) => {
    const actor = getStaff(c);
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const db = c.get('db');
    const target = await getTargetOrThrow(db, id);

    const changesAccess =
      (body.role !== undefined && body.role !== target.role) ||
      (body.isActive !== undefined && body.isActive !== target.isActive) ||
      body.locationId !== undefined;

    if (target.id === actor.id && changesAccess) {
      throw new ApiError(403, 'cannot_modify_self', 'You cannot change your own role or access');
    }
    if (target.telegramId === ownerTelegramId(c.env) && changesAccess) {
      throw new ApiError(403, 'cannot_modify_owner', 'The main owner cannot be changed');
    }
    if (target.id !== actor.id) {
      assertRoleAllowed(actor, target.role); // кем является сейчас
      if (body.role) assertRoleAllowed(actor, body.role); // кем станет
    }

    await db
      .update(staffMembers)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(staffMembers.id, id));

    const [dto] = await loadStaff(db, c.env, eq(staffMembers.id, id));
    return c.json(dto);
  },
);

staff.delete('/:id', validate('param', idParam), async (c) => {
  const actor = getStaff(c);
  const { id } = c.req.valid('param');
  const db = c.get('db');
  const target = await getTargetOrThrow(db, id);

  if (target.id === actor.id) throw new ApiError(403, 'cannot_modify_self', 'You cannot remove yourself');
  if (target.telegramId === ownerTelegramId(c.env)) {
    throw new ApiError(403, 'cannot_modify_owner', 'The main owner cannot be removed');
  }
  assertRoleAllowed(actor, target.role);

  // История заказов сохранится: ссылки на сотрудника в orders/history станут NULL (ON DELETE SET NULL)
  await db.delete(staffMembers).where(eq(staffMembers.id, id));
  return c.body(null, 204);
});

export default staff;
