import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { StaffRole } from '@shedevr/shared';
import { getActiveStaff } from '../auth/service';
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
 * Пускает только активных сотрудников с одной из ролей. owner проходит всегда.
 * Роль читается из БД на каждом запросе: деактивация сотрудника действует сразу, без ожидания истечения JWT.
 */
export function requireStaff(...roles: StaffRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const auth = c.get('auth');
    if (!auth) throw unauthorized();
    const staff = await getActiveStaff(c.get('db'), auth.telegramId);
    if (!staff) throw forbidden('Staff only');
    if (staff.role !== 'owner' && roles.length > 0 && !roles.includes(staff.role)) {
      throw forbidden(`Role ${staff.role} is not allowed`);
    }
    c.set('staff', {
      id: staff.id,
      role: staff.role,
      locationId: staff.locationId,
      displayName: staff.displayName,
    });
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
