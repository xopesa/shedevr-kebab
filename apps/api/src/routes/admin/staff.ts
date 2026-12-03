/**
 * /api/admin/staff — сотрудники с входом по логину и паролю.
 *   GET    /       список
 *   POST   /       { username, password, displayName, role, telegramId? }
 *   PATCH  /:id    { displayName?, role?, isActive?, telegramId?, password? }
 *   DELETE /:id
 *
 * Права (manageableRoles в @shedevr/shared): owner — любые роли; admin — operator/kitchen/courier.
 * Себе нельзя менять роль/доступ и удалять себя (пароль и имя — в «Mening profilim»).
 * Последнего активного владельца нельзя понизить, отключить или удалить.
 */
import { Hono } from 'hono';
import { and, count, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  MIN_PASSWORD,
  STAFF_ROLES,
  STAFF_ROLE_ORDER,
  USERNAME_RE,
  isValidTelegramId,
  manageableRoles,
  type StaffMemberDto,
  type StaffRole,
} from '@shedevr/shared';
import type { Db } from '../../db/client';
import { staffMembers } from '../../db/schema';
import type { AppEnv, StaffContext } from '../../env';
import { ApiError, notFound } from '../../lib/errors';
import { hashPassword } from '../../lib/password';
import { validate } from '../../lib/validate';
import { getStaff } from '../../middleware/auth';

const staff = new Hono<AppEnv>();

type StaffRow = typeof staffMembers.$inferSelect;
const toSec = (d: Date | null | undefined) => (d ? Math.floor(d.getTime() / 1000) : null);

const toDto = (s: StaffRow): StaffMemberDto => ({
  id: s.id,
  username: s.username,
  displayName: s.displayName,
  role: s.role,
  isActive: s.isActive,
  telegramId: s.telegramId,
  mustChangePassword: s.mustChangePassword,
  lastLoginAt: toSec(s.lastLoginAt),
  createdAt: toSec(s.createdAt)!,
});

function assertRoleAllowed(actor: StaffContext, role: StaffRole): void {
  if (!manageableRoles(actor.role).includes(role)) {
    throw new ApiError(403, 'role_not_allowed', `Role ${actor.role} cannot manage ${role}`);
  }
}

async function getTarget(db: Db, id: number) {
  const target = await db.query.staffMembers.findFirst({ where: eq(staffMembers.id, id) });
  if (!target) throw notFound('Staff member not found');
  return target;
}

async function assertNotLastOwner(db: Db, target: StaffRow) {
  if (target.role !== 'owner' || !target.isActive) return;
  const [n] = await db
    .select({ n: count() })
    .from(staffMembers)
    .where(and(eq(staffMembers.role, 'owner'), eq(staffMembers.isActive, true), ne(staffMembers.id, target.id)));
  if (!n?.n) throw new ApiError(403, 'last_owner', 'There must be at least one active owner');
}

async function assertTelegramFree(db: Db, telegramId: number | null | undefined, exceptId?: number) {
  if (!telegramId) return;
  const where = exceptId
    ? and(eq(staffMembers.telegramId, telegramId), ne(staffMembers.id, exceptId))
    : eq(staffMembers.telegramId, telegramId);
  if (await db.query.staffMembers.findFirst({ where })) {
    throw new ApiError(409, 'telegram_taken', 'This Telegram ID belongs to another staff member');
  }
}

const idParam = z.object({ id: z.coerce.number().int().positive() });
const telegramId = z.number().int().refine(isValidTelegramId, 'invalid telegram id').nullable().optional();

staff.get('/', async (c) => {
  const rows = await c.get('db').select().from(staffMembers);
  return c.json(
    rows
      .map(toDto)
      .sort(
        (a, b) =>
          Number(b.isActive) - Number(a.isActive) ||
          STAFF_ROLE_ORDER.indexOf(a.role) - STAFF_ROLE_ORDER.indexOf(b.role) ||
          a.displayName.localeCompare(b.displayName),
      ),
  );
});

staff.post(
  '/',
  validate(
    'json',
    z.object({
      username: z.string().trim().toLowerCase().regex(USERNAME_RE),
      password: z.string().min(MIN_PASSWORD).max(200),
      displayName: z.string().trim().min(1).max(64),
      role: z.enum(STAFF_ROLES),
      telegramId,
    }),
  ),
  async (c) => {
    const actor = getStaff(c);
    const b = c.req.valid('json');
    assertRoleAllowed(actor, b.role);
    const db = c.get('db');
    if (await db.query.staffMembers.findFirst({ where: eq(staffMembers.username, b.username) })) {
      throw new ApiError(409, 'username_taken', 'Username is already taken');
    }
    await assertTelegramFree(db, b.telegramId);

    const [created] = await db
      .insert(staffMembers)
      .values({
        username: b.username,
        passwordHash: await hashPassword(b.password),
        displayName: b.displayName,
        role: b.role,
        telegramId: b.telegramId ?? null,
        isActive: true,
        addedBy: actor.id,
      })
      .returning();
    return c.json(toDto(created!), 201);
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
        telegramId,
        password: z.string().min(MIN_PASSWORD).max(200).optional(),
      })
      .refine((b) => Object.keys(b).length > 0, 'empty update'),
  ),
  async (c) => {
    const actor = getStaff(c);
    const { id } = c.req.valid('param');
    const b = c.req.valid('json');
    const db = c.get('db');
    const target = await getTarget(db, id);

    const changesAccess =
      (b.role !== undefined && b.role !== target.role) || (b.isActive !== undefined && b.isActive !== target.isActive);
    if (target.id === actor.id && (changesAccess || b.password)) {
      throw new ApiError(403, 'cannot_modify_self', 'Use your profile to change your own password');
    }
    if (target.id !== actor.id) {
      assertRoleAllowed(actor, target.role);
      if (b.role) assertRoleAllowed(actor, b.role);
    }
    if ((b.role && b.role !== 'owner') || b.isActive === false) await assertNotLastOwner(db, target);
    if (b.telegramId !== undefined) await assertTelegramFree(db, b.telegramId, id);

    const [row] = await db
      .update(staffMembers)
      .set({
        ...(b.displayName !== undefined ? { displayName: b.displayName } : {}),
        ...(b.role !== undefined ? { role: b.role } : {}),
        ...(b.isActive !== undefined ? { isActive: b.isActive } : {}),
        ...(b.telegramId !== undefined ? { telegramId: b.telegramId } : {}),
        ...(b.password
          ? { passwordHash: await hashPassword(b.password), mustChangePassword: false, failedLogins: 0, lockedUntil: null }
          : {}),
        // Сброс пароля, смена роли или отключение — сотрудник выходит со всех устройств
        ...(b.password || changesAccess ? { sessionVersion: sql`${staffMembers.sessionVersion} + 1` } : {}),
        updatedAt: new Date(),
      })
      .where(eq(staffMembers.id, id))
      .returning();
    return c.json(toDto(row!));
  },
);

staff.delete('/:id', validate('param', idParam), async (c) => {
  const actor = getStaff(c);
  const { id } = c.req.valid('param');
  const db = c.get('db');
  const target = await getTarget(db, id);
  if (target.id === actor.id) throw new ApiError(403, 'cannot_modify_self', 'You cannot remove yourself');
  assertRoleAllowed(actor, target.role);
  await assertNotLastOwner(db, target);
  // История заказов сохранится: ссылки на сотрудника станут NULL (ON DELETE SET NULL)
  await db.delete(staffMembers).where(eq(staffMembers.id, id));
  return c.body(null, 204);
});

export default staff;
