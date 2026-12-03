import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { createDb } from './db/client';
import type { AppEnv, Env } from './env';
import { ApiError } from './lib/errors';
import { authOptional } from './middleware/auth';
import { corsMiddleware } from './middleware/cors';
import { runScheduled } from './cron';
import authRoutes from './routes/auth';
import adminRoutes from './routes/admin';
import menuRoutes from './routes/menu';
import orderRoutes from './routes/orders';
import mediaRoutes from './routes/media';
import botRoutes from './bot/webhook';

const app = new Hono<AppEnv>();

// CORP: cross-origin — фото из /media показываются на сайте с другого домена (Pages).
// Доступ к JSON API по-прежнему ограничен CORS.
app.use('*', secureHeaders({ crossOriginResourcePolicy: 'cross-origin' }));
app.use('/api/*', corsMiddleware);
app.use('*', async (c, next) => {
  c.set('db', createDb(c.env.DB));
  await next();
});
app.use('/api/*', authOptional);

app.get('/api/health', (c) => c.json({ ok: true, env: c.env.APP_ENV }));
app.route('/api/auth', authRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/menu', menuRoutes);
app.route('/api/orders', orderRoutes);
app.route('/media', mediaRoutes);
app.route('/telegram', botRoutes);

// Следующие модули:
// app.route('/api/kds', kdsRoutes)            — шаг 4 (polling)
// /telegram/webhook: кнопки операторов    — шаг 4 (клиентская часть бота готова)
// /api/admin: меню, стоп-лист, статистика    — шаг 5 (сотрудники уже есть)

app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404));

app.onError((err, c) => {
  if (err instanceof ApiError) {
    return c.json({ error: { code: err.code, message: err.message } }, err.status);
  }
  if (err instanceof HTTPException) {
    return c.json({ error: { code: 'http_error', message: err.message } }, err.status);
  }
  console.error('Unhandled error', err);
  return c.json({ error: { code: 'internal', message: 'Internal server error' } }, 500);
});

export default {
  fetch: app.fetch,
  scheduled: async (_event, env, ctx) => {
    ctx.waitUntil(runScheduled(env));
  },
} satisfies ExportedHandler<Env>;
