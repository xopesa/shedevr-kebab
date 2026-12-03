// Сессия сотрудника админ-панели (отдельно от клиентской Telegram-сессии).
import { sign, verify } from 'hono/jwt';
import type { Env } from '../env';

const ALG = 'HS256';
/** 7 дней: на кассе/телефоне оператора не нужно входить каждый день. */
const TTL = 7 * 24 * 3600;

export interface StaffSessionPayload {
  staffId: number;
  /** staff_members.session_version на момент входа. */
  version: number;
}

export async function issueStaffSession(env: Env, staff: { id: number; sessionVersion: number }) {
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + TTL;
  const token = await sign(
    { sub: String(staff.id), typ: 'staff', sv: staff.sessionVersion, iat: now, exp: expiresAt },
    env.JWT_SECRET,
    ALG,
  );
  return { token, expiresAt };
}

export async function readStaffSession(env: Env, token: string): Promise<StaffSessionPayload | null> {
  try {
    const p = await verify(token, env.JWT_SECRET, ALG);
    if (p.typ !== 'staff') return null;
    const staffId = Number(p.sub);
    const version = Number(p.sv);
    if (!Number.isSafeInteger(staffId) || !Number.isSafeInteger(version)) return null;
    return { staffId, version };
  } catch {
    return null;
  }
}
