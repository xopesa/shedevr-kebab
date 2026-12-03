/**
 * POST /telegram/webhook — апдейты бота.
 * Клиент: /start (приветствие + кнопка Mini App), /menu, /orders, /contacts, отправка контакта,
 * блокировка/разблокировка бота (users.can_message).
 * Кнопки операторов (Tasdiqlash / Bekor qilish) — модуль заказов для персонала.
 */
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { formatUzPhone, isUzPhone, normalizeUzPhone, type StoreInfoDto } from '@shedevr/shared';
import { upsertTelegramUser } from '../auth/service';
import type { Db } from '../db/client';
import { telegramUpdates, users } from '../db/schema';
import type { AppEnv, Env } from '../env';
import { safeEqual } from '../lib/crypto';
import { loadStoreInfo } from '../services/menu';
import { appButton, esc, inlineKeyboard, tg, type TgMessage, type TgUpdate, type TgUser } from './api';
import { botTexts } from './texts';

const route = new Hono<AppEnv>();

route.post('/webhook', async (c) => {
  const secret = c.req.header('X-Telegram-Bot-Api-Secret-Token') ?? '';
  if (!c.env.BOT_WEBHOOK_SECRET || !safeEqual(secret, c.env.BOT_WEBHOOK_SECRET)) {
    return c.json({ ok: false }, 403);
  }
  const update = await c.req.json<TgUpdate>().catch(() => null);
  if (!update?.update_id) return c.json({ ok: true });

  const db = c.get('db');
  // Telegram повторяет апдейт, если не получил 200 вовремя — обрабатываем каждый один раз
  const fresh = await db.insert(telegramUpdates).values({ updateId: update.update_id }).onConflictDoNothing().returning();
  if (!fresh.length) return c.json({ ok: true });

  try {
    await handleUpdate(c.env, db, update);
  } catch (e) {
    // Всегда 200: иначе Telegram будет бесконечно повторять «сломанный» апдейт
    console.error('bot update failed', update.update_id, e);
  }
  return c.json({ ok: true });
});

async function handleUpdate(env: Env, db: Db, u: TgUpdate) {
  if (u.my_chat_member && u.my_chat_member.chat.type === 'private') {
    const status = u.my_chat_member.new_chat_member.status;
    await db
      .update(users)
      .set({ canMessage: status === 'member' })
      .where(eq(users.telegramId, u.my_chat_member.from.id));
    return;
  }

  if (u.callback_query) {
    const q = u.callback_query;
    await tg(env.BOT_TOKEN, 'answerCallbackQuery', { callback_query_id: q.id });
    if (q.data === 'contacts' && q.message?.chat.type === 'private') {
      const user = await ensureUser(db, q.from);
      if (user) await sendContacts(env, db, q.message.chat.id, user.locale);
    }
    return;
  }

  const m = u.message;
  if (!m?.from || m.from.is_bot || m.chat.type !== 'private') return;
  const user = await ensureUser(db, m.from);
  if (!user) return; // заблокирован в системе
  const t = botTexts(user.locale);
  const send = (text: string, extra: Record<string, unknown> = {}) =>
    tg(env.BOT_TOKEN, 'sendMessage', { chat_id: m.chat.id, text, parse_mode: 'HTML', ...extra });

  if (m.contact) return handleContact(env, db, m, user.id, user.locale);

  const cmd = m.text?.trim().split(/[\s@]/)[0]?.toLowerCase();
  switch (cmd) {
    case '/orders':
      return send(t.ordersText, { reply_markup: inlineKeyboard([[appButton(t.btnOrders, `${env.WEB_APP_URL}/orders`)]]) });
    case '/contacts':
    case '/help':
      return sendContacts(env, db, m.chat.id, user.locale);
    default:
      // /start, /menu и любой другой текст — приветствие с кнопкой меню
      return sendWelcome(env, db, m.chat.id, m.from, user.locale);
  }
}

async function ensureUser(db: Db, from: TgUser) {
  try {
    return await upsertTelegramUser(db, from, { canMessage: true });
  } catch {
    return null;
  }
}

async function sendWelcome(env: Env, db: Db, chatId: number, from: TgUser, locale: 'uz' | 'ru') {
  const t = botTexts(locale);
  const store = await loadStoreInfo(db).catch(() => null);
  const caption = t.welcome(esc(from.first_name || from.username || ''), esc(store?.cafeName ?? 'Shedevr Kebab'));
  const reply_markup = inlineKeyboard([
    [appButton(t.btnMenu, `${env.WEB_APP_URL}/menu`)],
    [appButton(t.btnOrders, `${env.WEB_APP_URL}/orders`), { text: t.btnContacts, callback_data: 'contacts' }],
  ]);
  try {
    await tg(env.BOT_TOKEN, 'sendPhoto', {
      chat_id: chatId,
      photo: `${env.WEB_APP_URL}/brand/og-image.jpg`,
      caption,
      parse_mode: 'HTML',
      reply_markup,
    });
  } catch {
    // Фото недоступно (например, локальная разработка) — просто текст
    await tg(env.BOT_TOKEN, 'sendMessage', { chat_id: chatId, text: caption, parse_mode: 'HTML', reply_markup });
  }
}

function hoursText(store: StoreInfoDto): string | null {
  const open = store.workingHours.filter((h) => !h.isClosed);
  if (!open.length) return null;
  const fmt = (h: (typeof open)[number]) => `${h.opensAt}–${h.closesAt}`;
  return open.length === 7 && open.every((h) => fmt(h) === fmt(open[0]!)) ? fmt(open[0]!) : open.map(fmt).join(', ');
}

async function sendContacts(env: Env, db: Db, chatId: number, locale: 'uz' | 'ru') {
  const t = botTexts(locale);
  const store = await loadStoreInfo(db);
  const phone = store.location.phone ? formatUzPhone(store.location.phone) : null;
  await tg(env.BOT_TOKEN, 'sendMessage', {
    chat_id: chatId,
    text: t.contacts(esc(store.location.address), phone, hoursText(store)),
    parse_mode: 'HTML',
    reply_markup: inlineKeyboard([[appButton(t.btnMenu, `${env.WEB_APP_URL}/menu`)]]),
  });
}

/** Контакт, отправленный кнопкой «Поделиться номером» в чате бота. */
async function handleContact(env: Env, db: Db, m: TgMessage, userId: number, locale: 'uz' | 'ru') {
  const t = botTexts(locale);
  const own = m.contact!.user_id === m.from!.id;
  const phone = normalizeUzPhone(m.contact!.phone_number);
  if (!own || !phone || !isUzPhone(phone)) {
    await tg(env.BOT_TOKEN, 'sendMessage', { chat_id: m.chat.id, text: t.phoneNotUz, reply_markup: { remove_keyboard: true } });
    return;
  }
  await db.update(users).set({ phone, phoneVerified: true }).where(eq(users.id, userId));
  await tg(env.BOT_TOKEN, 'sendMessage', {
    chat_id: m.chat.id,
    text: t.phoneSaved(formatUzPhone(phone)),
    reply_markup: { remove_keyboard: true },
  });
}

export default route;
