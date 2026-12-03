// Пароли сотрудников: PBKDF2-SHA256 (WebCrypto, без зависимостей).
// Формат: 'pbkdf2$<iterations>$<salt base64>$<hash base64>'. 100 000 — максимум, который разрешает Workers.

import { safeEqual } from './crypto';

const ITERATIONS = 100_000;
const enc = new TextEncoder();

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(await derive(password, salt, ITERATIONS))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, iter, salt, hash] = stored.split('$');
  const iterations = Number(iter);
  if (alg !== 'pbkdf2' || !salt || !hash || !Number.isSafeInteger(iterations) || iterations > ITERATIONS) return false;
  const actual = b64(await derive(password, unb64(salt), iterations));
  return safeEqual(actual, hash);
}

/** Для несуществующего логина тоже тратим время на хеш — по времени ответа нельзя узнать, есть ли логин. */
const DUMMY = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
export async function burnPasswordCheck(password: string): Promise<void> {
  await verifyPassword(password, DUMMY);
}
