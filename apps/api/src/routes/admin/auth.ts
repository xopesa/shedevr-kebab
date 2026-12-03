/**
 * /api/admin/auth — вход в админ-панель по логину и паролю.
 *   POST  /login   { username, password }  → { token, expiresAt, me }
 *   GET   /me
 *   PATCH /me      { currentPassword, username?, displayName?, newPassword? }
 *
 * Перебор пароля: после 5 ошибок подряд логин блокируется на 15 минут.
 */
import { Hono } from 'hono';
import { and, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { MIN_PASSWORD, USERNAME_RE, normalizeUsername, type AdminLoginResponse, type AdminMe } from '@shedevr/shared';
import { issueStaffSession } from '../../auth/staff-session';
import type { Db } from '../../db/client';
import { staffMembers } from '../../db/schema';
import type { AppEnv } from '../../env';
import { ApiError, unauthorized } from '../../lib/errors';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../../lib/password';
import { validate } from '../../lib/validate';
import { getStaff, requireStaff } from '../../middleware/auth';

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

type StaffRow = typeof staffMembers.$inferSelect;

export const toAdminMe = (s: StaffRow): AdminMe => ({
  id: s.id,
  username: s.username,
  displayName: s.displayName,
  role: s.role,
  mustChangePassword: s.mustChangePassword,
});

const route = new Hono<AppEnv>();

const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(200),
});

route.post('/login', validate('json', loginSchema), async (c) => {
  const db = c.get('db');
  const { username, password } = c.req.valid('json');
  const row = await db.query.staffMembers.findFirst({ where: eq(staffMembers.username, normalizeUsername(username)) });
  const now = new Date();

  if (!row) {
    await burnPasswordCheck(password);
    throw new ApiError(401, 'invalid_credentials', 'Wrong username or password');
  }
  if (row.lockedUntil && row.lockedUntil > now) {
    throw new ApiError(429, 'too_many_attempts', 'Too many attempts, try again later');
  }
  if (!(await verifyPassword(password, row.passwordHash))) {
    const fails = row.failedLogins + 1;
    await db
      .update(staffMembers)
      .set(
        fails >= MAX_FAILS
          ? { failedLogins: 0, lockedUntil: new Date(now.getTime() + LOCK_MS) }
          : { failedLogins: fails },
      )
      .where(eq(staffMembers.id, row.id));
    throw new ApiError(401, 'invalid_credentials', 'Wrong username or password');
  }
  if (!row.isActive) throw new ApiError(403, 'account_disabled', 'Account is disabled');

  await db
    .update(staffMembers)
    .set({ failedLogins: 0, lockedUntil: null, lastLoginAt: now })
    .where(eq(staffMembers.id, row.id));
  const session = await issueStaffSession(c.env, row);
  return c.json({ ...session, me: toAdminMe(row) } satisfies AdminLoginResponse);
});

async function loadSelf(db: Db, id: number) {
  const row = await db.query.staffMembers.findFirst({ where: eq(staffMembers.id, id) });
  if (!row) throw unauthorized();
  return row;
}

route.get('/me', requireStaff(), async (c) => {
  return c.json(toAdminMe(await loadSelf(c.get('db'), getStaff(c).id)));
});

const updateMeSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  username: z.string().trim().toLowerCase().regex(USERNAME_RE).optional(),
  displayName: z.string().trim().min(1).max(64).optional(),
  newPassword: z.string().min(MIN_PASSWORD).max(200).optional(),
});

route.patch('/me', requireStaff(), validate('json', updateMeSchema), async (c) => {
  const db = c.get('db');
  const self = await loadSelf(db, getStaff(c).id);
  const b = c.req.valid('json');
  if (!(await verifyPassword(b.currentPassword, self.passwordHash))) {
    throw new ApiError(400, 'wrong_password', 'Current password is incorrect');
  }
  if (b.username && b.username !== self.username) {
    const taken = await db.query.staffMembers.findFirst({
      where: and(eq(staffMembers.username, b.username), ne(staffMembers.id, self.id)),
    });
    if (taken) throw new ApiError(409, 'username_taken', 'Username is already taken');
  }

  const [row] = await db
    .update(staffMembers)
    .set({
      ...(b.username ? { username: b.username } : {}),
      ...(b.displayName ? { displayName: b.displayName } : {}),
      ...(b.newPassword
        ? {
            passwordHash: await hashPassword(b.newPassword),
            mustChangePassword: false,
            // Остальные устройства разлогинятся; этому выдаём новый токен ниже
            sessionVersion: sql`${staffMembers.sessionVersion} + 1`,
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(staffMembers.id, self.id))
    .returning();

  const session = b.newPassword ? await issueStaffSession(c.env, row!) : null;
  return c.json({ me: toAdminMe(row!), ...(session ?? {}) });
});

export default route;
