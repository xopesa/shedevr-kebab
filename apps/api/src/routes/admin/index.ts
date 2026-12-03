import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { requireAuth, requireStaff } from '../../middleware/auth';
import staffRoutes from './staff';

/** /api/admin — только owner и admin (owner проходит requireStaff всегда). */
const admin = new Hono<AppEnv>();

admin.use('*', requireAuth, requireStaff('admin'));
admin.route('/staff', staffRoutes);

export default admin;
