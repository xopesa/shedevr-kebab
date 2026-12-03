import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { requireStaff } from '../../middleware/auth';
import authRoutes from './auth';
import menuRoutes from './menu';
import orderRoutes from './orders';
import staffRoutes from './staff';

/**
 * /api/admin — отдельная админ-панель (shedevr-admin.pages.dev), вход по логину и паролю.
 *   /auth   — вход и свой профиль
 *   /orders — операторы и админы (owner проходит всегда)
 *   /menu, /staff — только админы
 */
const admin = new Hono<AppEnv>();

admin.route('/auth', authRoutes);

for (const [path, roles] of [
  ['/orders', ['admin', 'operator']],
  ['/menu', ['admin']],
  ['/staff', ['admin']],
] as const) {
  admin.use(path, requireStaff(...roles));
  admin.use(`${path}/*`, requireStaff(...roles));
}

admin.route('/orders', orderRoutes);
admin.route('/menu', menuRoutes);
admin.route('/staff', staffRoutes);

export default admin;
