import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { StaffRole } from '@shedevr/shared';
import { eq } from 'drizzle-orm';
import { readStaffSession } from '../auth/staff-session';
import { staffMembers } from '../db/schema';
import { readSession } from '../auth/jwt';
import type { AppEnv, AuthContext, StaffContext } from '../env';
import { forbidden, unauthorized } from '../lib/errors';

/** Читает `Authorization: Bearer <jwt>`, если есть. Никогда не отклоняет запрос. */
export const authOptional = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization');
  if (header?.startsWith('Bearer ')) {
    const session = await readSession(c.env, header.slice(7).trim());
    if (session) c.set('auth', session);
  }
  await next();
});

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.get('auth')) throw unauthorized();
  await next();
});

/**
 * Админ-панель: сессия сотрудника (логин/пароль), не клиентская Telegram-сессия.
 * Сотрудник читается из БД на каждом запросе: отключение или смена пароля действуют сразу.
 * owner проходит всегда; без ролей — любой активный сотрудник.
 */
export function requireStaff(...roles: StaffRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    let staff = c.get('staff');
    if (!staff) {
      const header = c.req.header('Authorization');
      const session = header?.startsWith('Bearer ') ? await readStaffSession(c.env, header.slice(7).trim()) : null;
      if (!session) throw unauthorized();
      const row = await c.get('db').query.staffMembers.findFirst({ where: eq(staffMembers.id, session.staffId) });
      if (!row || !row.isActive || row.sessionVersion !== session.version) throw unauthorized('Session expired');
      staff = { id: row.id, role: row.role, locationId: row.locationId, displayName: row.displayName };
      c.set('staff', staff);
    }
    if (staff.role !== 'owner' && roles.length > 0 && !roles.includes(staff.role)) {
      throw forbidden(`Role ${staff.role} is not allowed`);
    }
    await next();
  });
}

/** Для обработчиков за requireAuth / requireStaff — без проверок на undefined. */
export function getAuth(c: Context<AppEnv>): AuthContext {
  const auth = c.get('auth');
  if (!auth) throw unauthorized();
  return auth;
}

export function getStaff(c: Context<AppEnv>): StaffContext {
  const staff = c.get('staff');
  if (!staff) throw forbidden('Staff only');
  return staff;
}
