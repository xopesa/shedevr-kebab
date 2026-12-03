/**
 * Телефоны Узбекистана: канонический формат хранения — E.164 `+998XXXXXXXXX` (13 символов).
 */

const UZ_PHONE_RE = /^\+998\d{9}$/;

/** Приводит ввод («90 123 45 67», «998901234567», «+998 (90) 123-45-67») к +998XXXXXXXXX или null. */
export function normalizeUzPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  let national: string;
  if (digits.length === 12 && digits.startsWith('998')) national = digits.slice(3);
  else if (digits.length === 9) national = digits;
  else return null;
  const phone = `+998${national}`;
  return UZ_PHONE_RE.test(phone) ? phone : null;
}

export function isUzPhone(phone: string): boolean {
  return UZ_PHONE_RE.test(phone);
}

/** +998901234567 → «+998 90 123 45 67» */
export function formatUzPhone(phone: string): string {
  if (!isUzPhone(phone)) return phone;
  const n = phone.slice(4);
  return `+998 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 7)} ${n.slice(7, 9)}`;
}
