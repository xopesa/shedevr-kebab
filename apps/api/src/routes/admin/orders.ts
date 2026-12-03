/**
 * /api/admin/orders — заказы для операторов и админов.
 *   GET   /?view=active                 все незавершённые (new, preparing, ready, delivering)
 *   GET   /?view=day&date=YYYY-MM-DD    все заказы бизнес-дня (история, выручка)
 *   GET   /:publicId/history            история статусов
 *   POST  /:publicId/status             { status, reason? }
 *   PATCH /:publicId/payment            { paid }
 */
import { Hono } from 'hono';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { ACTIVE_STATUSES, ORDER_STATUSES, type AdminOrderDto, type OrderHistoryEntry } from '@shedevr/shared';
import { orderStatusHistory, orders, staffMembers } from '../../db/schema';
import type { AppEnv } from '../../env';
import type { Db } from '../../db/client';
import { notFound } from '../../lib/errors';
import { tashkentNow } from '../../lib/time';
import { validate } from '../../lib/validate';
import { getStaff } from '../../middleware/auth';
import { changeOrderStatus } from '../../services/order-status';
import { loadOrderDtos, type OrderRow } from '../../services/orders';

const route = new Hono<AppEnv>();

const sec = (d: Date) => Math.floor(d.getTime() / 1000);

async function toAdminDtos(db: Db, rows: OrderRow[]): Promise<AdminOrderDto[]> {
  const staffIds = [...new Set(rows.map((r) => r.confirmedBy).filter((x): x is number => x !== null))];
  const [dtos, staff] = await Promise.all([
    loadOrderDtos(db, rows),
    staffIds.length
      ? db.select({ id: staffMembers.id, name: staffMembers.displayName }).from(staffMembers).where(inArray(staffMembers.id, staffIds))
      : Promise.resolve([]),
  ]);
  const names = new Map(staff.map((s) => [s.id, s.name]));
  return rows.map((r, i) => ({
    ...dtos[i]!,
    id: r.id,
    source: r.source,
    businessDate: r.businessDate,
    confirmedByName: r.confirmedBy ? (names.get(r.confirmedBy) ?? null) : null,
    updatedAt: sec(r.updatedAt),
  }));
}

async function findOrder(db: Db, publicId: string) {
  const order = await db.query.orders.findFirst({ where: eq(orders.publicId, publicId) });
  if (!order) throw notFound('Order not found');
  return order;
}

const listQuery = z.object({
  view: z.enum(['active', 'day']).default('active'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

route.get('/', validate('query', listQuery), async (c) => {
  const { view, date } = c.req.valid('query');
  const db = c.get('db');
  const rows =
    view === 'active'
      ? await db.query.orders.findMany({
          where: inArray(orders.status, [...ACTIVE_STATUSES]),
          orderBy: asc(orders.createdAt),
          limit: 300,
        })
      : await db.query.orders.findMany({
          where: eq(orders.businessDate, date ?? tashkentNow().date),
          orderBy: desc(orders.createdAt),
          limit: 1000,
        });
  c.header('Cache-Control', 'no-store');
  return c.json(await toAdminDtos(db, rows));
});

const idParam = z.object({ publicId: z.string().min(8).max(32) });

route.get('/:publicId/history', validate('param', idParam), async (c) => {
  const db = c.get('db');
  const order = await findOrder(db, c.req.valid('param').publicId);
  const rows = await db
    .select({ h: orderStatusHistory, name: staffMembers.displayName })
    .from(orderStatusHistory)
    .leftJoin(staffMembers, eq(staffMembers.id, orderStatusHistory.staffId))
    .where(eq(orderStatusHistory.orderId, order.id))
    .orderBy(asc(orderStatusHistory.createdAt), asc(orderStatusHistory.id));
  return c.json(
    rows.map(
      ({ h, name }): OrderHistoryEntry => ({ from: h.fromStatus, to: h.toStatus, at: sec(h.createdAt), staffName: name, note: h.note }),
    ),
  );
});

route.post(
  '/:publicId/status',
  validate('param', idParam),
  validate('json', z.object({ status: z.enum(ORDER_STATUSES), reason: z.string().trim().max(300).optional() })),
  async (c) => {
    const db = c.get('db');
    const order = await findOrder(db, c.req.valid('param').publicId);
    const { status, reason } = c.req.valid('json');
    const updated = await changeOrderStatus(
      c.env,
      db,
      order,
      status,
      { staff: getStaff(c), via: 'admin', reason },
      (p) => c.executionCtx.waitUntil(p),
    );
    return c.json((await toAdminDtos(db, [updated]))[0]);
  },
);

route.patch(
  '/:publicId/payment',
  validate('param', idParam),
  validate('json', z.object({ paid: z.boolean() })),
  async (c) => {
    const db = c.get('db');
    const order = await findOrder(db, c.req.valid('param').publicId);
    const { paid } = c.req.valid('json');
    const now = new Date();
    const [updated] = await db
      .update(orders)
      .set({ paymentStatus: paid ? 'paid' : 'unpaid', paidAt: paid ? now : null, updatedAt: now })
      .where(and(eq(orders.id, order.id)))
      .returning();
    return c.json((await toAdminDtos(db, [updated!]))[0]);
  },
);

export default route;
