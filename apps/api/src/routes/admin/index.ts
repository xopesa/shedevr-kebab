import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { requireAuth, requireStaff } from '../../middleware/auth';
import menuRoutes from './menu';
import orderRoutes from './orders';
import staffRoutes from './staff';

/**
 * /api/admin
 *   /orders — операторы и админы (owner проходит requireStaff всегда)
 *   /menu, /staff — только админы
 */
const admin = new Hono<AppEnv>();

admin.use('*', requireAuth);
admin.use('/orders/*', requireStaff('admin', 'operator'));
admin.use('/orders', requireStaff('admin', 'operator'));
admin.use('/menu/*', requireStaff('admin'));
admin.use('/menu', requireStaff('admin'));
admin.use('/staff/*', requireStaff('admin'));
admin.use('/staff', requireStaff('admin'));

admin.route('/orders', orderRoutes);
admin.route('/menu', menuRoutes);
admin.route('/staff', staffRoutes);

export default admin;
