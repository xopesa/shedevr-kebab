import { sign, verify } from 'hono/jwt';
import type { AuthContext, Env } from '../env';

const ALG = 'HS256';

export interface IssuedSession {
  token: string;
  /** unix seconds */
  expiresAt: number;
}

/** В токене только идентификаторы. Роль сотрудника проверяется по БД на каждом staff-запросе. */
export async function issueSession(
  env: Env,
  user: { id: number; telegramId: number },
): Promise<IssuedSession> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = Number(env.SESSION_TTL_SEC) || 30 * 24 * 3600;
  const expiresAt = now + ttl;
  const token = await sign(
    { sub: String(user.id), tid: user.telegramId, iat: now, exp: expiresAt },
    env.JWT_SECRET,
    ALG,
  );
  return { token, expiresAt };
}

/** null — токен невалиден/просрочен. */
export async function readSession(env: Env, token: string): Promise<AuthContext | null> {
  try {
    const payload = await verify(token, env.JWT_SECRET, ALG);
    const userId = Number(payload.sub);
    const telegramId = Number(payload.tid);
    if (!Number.isSafeInteger(userId) || !Number.isSafeInteger(telegramId)) return null;
    return { userId, telegramId };
  } catch {
    return null;
  }
}
