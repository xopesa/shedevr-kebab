/**
 * Смена статуса заказа сотрудником (админка, позже — кнопки в Telegram и экран кухни).
 *  - переход проверяется по nextStatuses (самовывоз не бывает «у курьера»);
 *  - обновление условное (WHERE status = from): если два оператора нажали одновременно,
 *    второй получает 409 status_conflict, а не перезаписывает чужое действие;
 *  - отметки времени для статистики, история, уведомление клиента в Telegram.
 */
import { and, eq } from 'drizzle-orm';
import { nextStatuses, type OrderStatus } from '@shedevr/shared';
import { notifyCustomerStatus } from '../bot/notify';
import type { Db } from '../db/client';
import { orderStatusHistory, orders } from '../db/schema';
import type { Env, StaffContext } from '../env';
import { ApiError } from '../lib/errors';
import type { OrderRow } from './orders';

export async function changeOrderStatus(
  env: Env,
  db: Db,
  order: OrderRow,
  to: OrderStatus,
  opts: { staff: StaffContext; via: 'admin' | 'kds' | 'telegram'; reason?: string },
  waitUntil: (p: Promise<unknown>) => void,
): Promise<OrderRow> {
  if (!nextStatuses(order.status, order.type).includes(to)) {
    throw new ApiError(409, 'status_transition_invalid', `Cannot change ${order.status} → ${to}`);
  }
  const now = new Date();
  const reason = opts.reason?.trim() || null;

  const patch: Partial<typeof orders.$inferInsert> = { status: to, updatedAt: now };
  if (to === 'preparing') Object.assign(patch, { confirmedAt: now, confirmedBy: opts.staff.id });
  if (to === 'ready') patch.readyAt = now;
  if (to === 'delivering') patch.deliveringAt = now;
  if (to === 'completed') {
    patch.completedAt = now;
    // Наличные получены при выдаче/доставке
    if (order.paymentMethod === 'cash' && order.paymentStatus === 'unpaid') Object.assign(patch, { paymentStatus: 'paid', paidAt: now });
  }
  if (to === 'cancelled') Object.assign(patch, { cancelledAt: now, cancelReason: reason });

  const [updated] = await db
    .update(orders)
    .set(patch)
    .where(and(eq(orders.id, order.id), eq(orders.status, order.status)))
    .returning();
  if (!updated) throw new ApiError(409, 'status_conflict', 'Order status was changed by someone else');

  await db.insert(orderStatusHistory).values({
    orderId: order.id,
    fromStatus: order.status,
    toStatus: to,
    actorType: 'staff',
    staffId: opts.staff.id,
    via: opts.via,
    note: reason,
  });

  if (updated.userId) {
    waitUntil(
      notifyCustomerStatus(env, db, updated.userId, updated).catch((e) => console.error('notify status failed', e)),
    );
  }
  return updated;
}
