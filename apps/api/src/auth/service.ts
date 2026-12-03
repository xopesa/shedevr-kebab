import type { AuthUser } from '@shedevr/shared';
import type { Db } from '../db/client';
import { users } from '../db/schema';
import { forbidden } from '../lib/errors';
import type { TelegramUser } from './telegram';

type UserRow = typeof users.$inferSelect;

/**
 * Создаёт/обновляет пользователя по Telegram ID.
 * Профильные поля обновляются при каждом входе.
 */
export async function upsertTelegramUser(
  db: Db,
  tg: TelegramUser,
  opts: { canMessage?: boolean } = {},
): Promise<UserRow> {
  const now = new Date();
  const profile = {
    firstName: tg.first_name || null,
    lastName: tg.last_name ?? null,
    username: tg.username ?? null,
    ...(tg.photo_url ? { photoUrl: tg.photo_url } : {}),
    // Только «включаем»: false из initData не значит, что пользователь не нажимал /start в боте
    ...(opts.canMessage ? { canMessage: true } : {}),
    lastSeenAt: now,
  };

  const [row] = await db
    .insert(users)
    .values({ telegramId: tg.id, ...profile })
    .onConflictDoUpdate({ target: users.telegramId, set: { ...profile, updatedAt: now } })
    .returning();

  if (!row) throw new Error('user upsert returned nothing');
  if (row.isBlocked) throw forbidden('User is blocked');
  return row;
}

export function toAuthUser(user: UserRow): AuthUser {
  return {
    id: user.id,
    telegramId: user.telegramId,
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    photoUrl: user.photoUrl,
    phone: user.phone,
    phoneVerified: user.phoneVerified,
  };
}
