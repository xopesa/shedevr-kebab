import { eq } from 'drizzle-orm';
import { formatSom, formatUzPhone, type OrderDto, type OrderStatus } from '@shedevr/shared';
import type { Db } from '../db/client';
import { orders, users } from '../db/schema';
import type { Env } from '../env';
import { appButton, esc, inlineKeyboard, tg, TelegramApiError } from './api';
import { t } from './texts';

type UserRow = typeof users.$inferSelect;

async function sendToCustomer(env: Env, db: Db, user: UserRow, text: string, url: string, btn: string) {
  try {
    return await tg<{ message_id: number }>(env.BOT_TOKEN, 'sendMessage', {
      chat_id: user.telegramId,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: inlineKeyboard([[appButton(btn, url)]]),
    });
  } catch (e) {
    // 403 — бот заблокирован или /start ещё не нажимали: больше не пытаемся
    if (e instanceof TelegramApiError && (e.isBlockedByUser || e.code === 400)) {
      await db.update(users).set({ canMessage: false }).where(eq(users.id, user.id));
      return null;
    }
    throw e;
  }
}

/** Клиенту в личку: «Заказ №N принят» с составом, суммой и кнопкой отслеживания. Один раз на заказ. */
export async function notifyCustomerOrderCreated(env: Env, db: Db, userId: number, dto: OrderDto): Promise<void> {
  const [user, row] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, userId) }),
    db.query.orders.findFirst({ where: eq(orders.publicId, dto.publicId), columns: { id: true, customerMessageId: true } }),
  ]);
  // Повтор запроса с тем же Idempotency-Key — сообщение уже отправлено
  if (!user || !row || row.customerMessageId || !user.canMessage || user.isBlocked) return;

  const lines = dto.items.map((it) => {
    const name = esc(it.name.uz);
    const mods = it.modifiers.map((m) => esc(m.name.uz)).join(', ');
    return `• ${name}${mods ? ` <i>(${mods})</i>` : ''} × ${it.quantity} — ${formatSom(it.lineTotal)}`;
  });

  const parts = [
    t.orderCreated(dto.dailyNumber),
    lines.join('\n'),
    [
      dto.type === 'delivery'
        ? `${t.deliveryFee}: ${
            dto.deliveryFeeNegotiable ? t.negotiable : dto.deliveryFee ? formatSom(dto.deliveryFee) : t.free
          }`
        : null,
      `<b>${t.total}: ${formatSom(dto.total)}</b>`,
      `${t.payment}: ${t.pay[dto.paymentMethod]}`,
      dto.type === 'delivery'
        ? `${t.delivery}${dto.deliveryZoneName ? ` (${esc(dto.deliveryZoneName)})` : ''}: ${esc(dto.addressLine ?? '')}`
        : t.pickup,
      `📞 ${formatUzPhone(dto.customerPhone)}`,
    ]
      .filter(Boolean)
      .join('\n'),
    dto.card ? t.cardHint(dto.card.number, esc(dto.card.holder)) : null,
    t.orderWaitConfirm,
  ].filter(Boolean);

  const msg = await sendToCustomer(env, db, user, parts.join('\n\n'), `${env.WEB_APP_URL}/order/${dto.publicId}`, t.btnTrack);
  if (msg) await db.update(orders).set({ customerMessageId: msg.message_id }).where(eq(orders.id, row.id));
}

/** Клиенту: смена статуса (вызывается из модуля кухни/операторов). */
export async function notifyCustomerStatus(
  env: Env,
  db: Db,
  userId: number,
  order: { publicId: string; dailyNumber: number; status: OrderStatus; cancelReason?: string | null },
): Promise<void> {
  if (order.status === 'new') return;
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user || !user.canMessage || user.isBlocked) return;
  const text =
    `<b>№${order.dailyNumber}</b> — ${t.status[order.status]}` +
    (order.status === 'cancelled' && order.cancelReason ? `\n${esc(order.cancelReason)}` : '');
  await sendToCustomer(env, db, user, text, `${env.WEB_APP_URL}/order/${order.publicId}`, t.btnTrack);
}
