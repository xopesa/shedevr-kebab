import { and, eq, isNull, ne, or } from 'drizzle-orm';
import type { AuthUser, Locale } from '@shedevr/shared';
import type { Db } from '../db/client';
import { staffMembers, users } from '../db/schema';
import type { Env } from '../env';
import { forbidden } from '../lib/errors';
import type { TelegramUser } from './telegram';

type UserRow = typeof users.$inferSelect;
type StaffRow = typeof staffMembers.$inferSelect;

function localeFromTelegram(code: string | undefined): Locale {
  return code?.toLowerCase().startsWith('ru') ? 'ru' : 'uz';
}

function displayNameOf(tg: TelegramUser): string {
  return [tg.first_name, tg.last_name].filter(Boolean).join(' ') || tg.username || String(tg.id);
}

/**
 * Создаёт/обновляет пользователя по Telegram ID.
 * Профильные поля обновляются при каждом входе; locale — только при создании
 * (дальше пользователь меняет язык сам).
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
    .values({ telegramId: tg.id, locale: localeFromTelegram(tg.language_code), ...profile })
    .onConflictDoUpdate({ target: users.telegramId, set: { ...profile, updatedAt: now } })
    .returning();

  if (!row) throw new Error('user upsert returned nothing');
  if (row.isBlocked) throw forbidden('User is blocked');
  return row;
}

/**
 * Привязка к сотруднику:
 *  - Telegram ID == OWNER_TELEGRAM_ID → гарантируем активную запись owner (bootstrap первого владельца);
 *  - иначе, если владелец заранее добавил этот Telegram ID в сотрудники, — проставляем user_id.
 * Возвращает активную запись сотрудника или null.
 */
export async function linkStaff(
  db: Db,
  env: Env,
  user: UserRow,
  tg: TelegramUser,
): Promise<StaffRow | null> {
  const ownerTid = Number(env.OWNER_TELEGRAM_ID);
  const now = new Date();

  if (Number.isSafeInteger(ownerTid) && ownerTid > 0 && ownerTid === user.telegramId) {
    const [owner] = await db
      .insert(staffMembers)
      .values({
        telegramId: user.telegramId,
        userId: user.id,
        displayName: displayNameOf(tg),
        role: 'owner',
        isActive: true,
      })
      .onConflictDoUpdate({
        target: staffMembers.telegramId,
        set: { userId: user.id, role: 'owner', isActive: true, updatedAt: now },
      })
      .returning();
    return owner ?? null;
  }

  // Привязываем user_id, если ещё не привязан (или привязан к старой записи users)
  await db
    .update(staffMembers)
    .set({ userId: user.id, updatedAt: now })
    .where(
      and(
        eq(staffMembers.telegramId, user.telegramId),
        or(isNull(staffMembers.userId), ne(staffMembers.userId, user.id)),
      ),
    );

  return getActiveStaff(db, user.telegramId);
}

export async function getActiveStaff(db: Db, telegramId: number): Promise<StaffRow | null> {
  const staff = await db.query.staffMembers.findFirst({
    where: and(eq(staffMembers.telegramId, telegramId), eq(staffMembers.isActive, true)),
  });
  return staff ?? null;
}

export function toAuthUser(user: UserRow, staff: StaffRow | null): AuthUser {
  return {
    id: user.id,
    telegramId: user.telegramId,
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    photoUrl: user.photoUrl,
    phone: user.phone,
    phoneVerified: user.phoneVerified,
    locale: user.locale,
    staff: staff
      ? {
          id: staff.id,
          role: staff.role,
          locationId: staff.locationId,
          displayName: staff.displayName,
        }
      : null,
  };
}
