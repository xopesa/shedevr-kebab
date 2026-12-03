/**
 * /api/orders (только для вошедших клиентов)
 *   POST /             создать заказ (заголовок Idempotency-Key — защита от двойного нажатия)
 *   GET  /my           мои заказы (последние 30)
 *   GET  /:publicId    один заказ — для страницы отслеживания (polling)
 */
import { Hono } from 'hono';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { ORDER_TYPES, PAYMENT_METHODS } from '@shedevr/shared';
import { getActiveStaff } from '../auth/service';
import { orders } from '../db/schema';
import type { AppEnv } from '../env';
import { notFound } from '../lib/errors';
import { validate } from '../lib/validate';
import { getAuth, requireAuth } from '../middleware/auth';
import { createOrder, loadOrderDto } from '../services/orders';
import { notifyCustomerOrderCreated } from '../bot/notify';

const route = new Hono<AppEnv>();
route.use('*', requireAuth);

const str = (max: number) => z.string().trim().max(max);

const createSchema = z.object({
  type: z.enum(ORDER_TYPES),
  paymentMethod: z.enum(PAYMENT_METHODS),
  customerName: str(64).min(1),
  phone: str(32).min(9),
  address: z
    .object({
      addressLine: str(200).min(3),
      entrance: str(20).optional(),
      floor: str(20).optional(),
      apartment: str(20).optional(),
      landmark: str(200).optional(),
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
    })
    .optional(),
  deliveryZoneId: z.number().int().positive().optional(),
  comment: str(500).optional(),
  changeFrom: z.number().int().positive().max(10_000_000).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(50),
        comment: str(200).optional(),
        modifiers: z
          .array(z.object({ modifierId: z.number().int().positive(), quantity: z.number().int().min(1).max(10) }))
          .max(30)
          .default([]),
      }),
    )
    .min(1)
    .max(50),
});

route.post('/', validate('json', createSchema), async (c) => {
  const { userId } = getAuth(c);
  const body = c.req.valid('json');
  const key = c.req.header('Idempotency-Key')?.slice(0, 64) || null;
  const source = c.req.header('X-Client') === 'miniapp' ? 'miniapp' : 'web';
  const db = c.get('db');

  const order = await createOrder(db, body, { userId, source, idempotencyKey: key });
  const dto = await loadOrderDto(db, order);
  // Клиенту в Telegram — «Заказ №N принят» (не задерживает ответ)
  c.executionCtx.waitUntil(
    notifyCustomerOrderCreated(c.env, db, userId, dto).catch((e) => console.error('notify customer failed', e)),
  );
  // TODO(шаг 4): уведомление операторам в Telegram с кнопками [✅ Tasdiqlash] [❌ Bekor qilish]
  return c.json(dto, 201);
});

route.get('/my', async (c) => {
  const { userId } = getAuth(c);
  const db = c.get('db');
  const rows = await db.query.orders.findMany({
    where: eq(orders.userId, userId),
    orderBy: desc(orders.createdAt),
    limit: 30,
  });
  return c.json(await Promise.all(rows.map((o) => loadOrderDto(db, o))));
});

route.get('/:publicId', validate('param', z.object({ publicId: z.string().min(8).max(32) })), async (c) => {
  const { userId, telegramId } = getAuth(c);
  const db = c.get('db');
  const order = await db.query.orders.findFirst({ where: eq(orders.publicId, c.req.valid('param').publicId) });
  if (!order) throw notFound();
  // Свой заказ — клиенту; любой — сотруднику
  if (order.userId !== userId && !(await getActiveStaff(db, telegramId))) throw notFound();
  return c.json(await loadOrderDto(db, order));
});

export default route;
