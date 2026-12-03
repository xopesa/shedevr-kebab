/**
 * /api/auth
 *   POST  /miniapp     { initData }                 — вход внутри Telegram Mini App
 *   POST  /widget      { ...данные Login Widget }    — вход в браузере
 *   POST  /dev         { telegramId, firstName? }   — ТОЛЬКО локально (APP_ENV=development + localhost)
 *   GET   /me                                       — текущий пользователь
 *   PATCH /me          { locale }
 *   PUT   /me/phone    { contactResponse } | { phone } — телефон (requestContact или ручной ввод)
 */
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { LOCALES, normalizeUzPhone, type AuthResponse } from '@shedevr/shared';
import { issueSession } from '../auth/jwt';
import { getActiveStaff, linkStaff, toAuthUser, upsertTelegramUser } from '../auth/service';
import {
  verifyContactResponse,
  verifyLoginWidget,
  verifyMiniAppInitData,
  type TelegramUser,
} from '../auth/telegram';
import { users } from '../db/schema';
import type { AppEnv } from '../env';
import { ApiError, badRequest, forbidden, notFound } from '../lib/errors';
import { validate } from '../lib/validate';
import { getAuth, requireAuth } from '../middleware/auth';
import type { Context } from 'hono';

const auth = new Hono<AppEnv>();

async function completeLogin(
  c: Context<AppEnv>,
  tg: TelegramUser,
  opts: { canMessage?: boolean } = {},
): Promise<AuthResponse> {
  const db = c.get('db');
  const user = await upsertTelegramUser(db, tg, opts);
  const staff = await linkStaff(db, c.env, user, tg);
  const session = await issueSession(c.env, user);
  return { ...session, user: toAuthUser(user, staff) };
}

// ── Mini App ────────────────────────────────────────────────────────────────
auth.post(
  '/miniapp',
  validate('json', z.object({ initData: z.string().min(1).max(4096) })),
  async (c) => {
    const { initData } = c.req.valid('json');
    const data = await verifyMiniAppInitData(initData, c.env.BOT_TOKEN);
    return c.json(await completeLogin(c, data.user, { canMessage: data.user.allows_write_to_pm }));
  },
);

// ── Login Widget ────────────────────────────────────────────────────────────
// looseObject: неизвестные поля сохраняем — они участвуют в подписи.
const widgetSchema = z.looseObject({
  id: z.union([z.number(), z.string()]),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  username: z.string().optional(),
  photo_url: z.string().optional(),
  auth_date: z.union([z.number(), z.string()]),
  hash: z.string().length(64),
});

auth.post('/widget', validate('json', widgetSchema), async (c) => {
  const payload = c.req.valid('json') as Record<string, string | number | undefined>;
  const tg = await verifyLoginWidget(payload, c.env.BOT_TOKEN);
  // Виджет запрашивает data-request-access="write" → бот может писать.
  // Если пользователь всё же запретил — бот поймает 403 при отправке и сбросит флаг.
  return c.json(await completeLogin(c, tg, { canMessage: true }));
});

// ── Локальный вход без Telegram (Login Widget не работает на localhost) ─────
auth.post(
  '/dev',
  validate(
    'json',
    z.object({
      telegramId: z.number().int().positive(),
      firstName: z.string().max(64).optional(),
    }),
  ),
  async (c) => {
    const host = new URL(c.req.url).hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (c.env.APP_ENV !== 'development' || !isLocal) throw notFound();
    const { telegramId, firstName } = c.req.valid('json');
    return c.json(await completeLogin(c, { id: telegramId, first_name: firstName ?? 'Dev' }));
  },
);

// ── Профиль ─────────────────────────────────────────────────────────────────
auth.get('/me', requireAuth, async (c) => {
  const { userId, telegramId } = getAuth(c);
  const db = c.get('db');
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) throw new ApiError(401, 'unauthorized', 'User no longer exists');
  if (user.isBlocked) throw forbidden('User is blocked');
  const staff = await getActiveStaff(db, telegramId);
  return c.json(toAuthUser(user, staff));
});

auth.patch(
  '/me',
  requireAuth,
  validate('json', z.object({ locale: z.enum(LOCALES) })),
  async (c) => {
    const { userId, telegramId } = getAuth(c);
    const db = c.get('db');
    const [user] = await db
      .update(users)
      .set({ locale: c.req.valid('json').locale, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    if (!user) throw notFound();
    return c.json(toAuthUser(user, await getActiveStaff(db, telegramId)));
  },
);

/**
 * Телефон обязателен для заказа.
 *  - Mini App: фронт вызывает WebApp.requestContact() и присылает `response` (подписан Telegram) → phoneVerified=true
 *  - Браузер: ручной ввод +998 XX XXX XX XX → phoneVerified=false (подтверждается звонком оператора)
 */
const phoneSchema = z.union([
  z.object({ contactResponse: z.string().min(1).max(4096) }),
  z.object({ phone: z.string().min(9).max(32) }),
]);

auth.put('/me/phone', requireAuth, validate('json', phoneSchema), async (c) => {
  const { userId, telegramId } = getAuth(c);
  const body = c.req.valid('json');

  let phone: string | null;
  let verified: boolean;
  if ('contactResponse' in body) {
    const contact = await verifyContactResponse(body.contactResponse, c.env.BOT_TOKEN);
    if (contact.userId !== telegramId) throw forbidden('Contact belongs to another user');
    phone = normalizeUzPhone(contact.phoneNumber);
    verified = true;
  } else {
    phone = normalizeUzPhone(body.phone);
    verified = false;
  }
  if (!phone) throw badRequest('phone_invalid', 'Only Uzbekistan numbers (+998) are accepted');

  const db = c.get('db');
  const [user] = await db
    .update(users)
    .set({ phone, phoneVerified: verified, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning();
  if (!user) throw notFound();
  return c.json(toAuthUser(user, await getActiveStaff(db, telegramId)));
});

export default auth;
