/**
 * Проверка подписи данных Telegram.
 *
 * Mini App initData (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app):
 *   secret = HMAC_SHA256(key="WebAppData", msg=bot_token)
 *   hash   = hex(HMAC_SHA256(key=secret, msg=data_check_string))
 *   data_check_string — все поля, КРОМЕ hash, отсортированные по ключу, "k=v" через \n.
 *   (поле `signature`, если есть, в строку входит — исключается только hash)
 *
 * Тот же алгоритм подписывает ответ WebApp.requestContact() — им проверяем телефон.
 *
 * Login Widget (https://core.telegram.org/widgets/login#checking-authorization):
 *   secret = SHA256(bot_token)
 *   hash   = hex(HMAC_SHA256(key=secret, msg=data_check_string))
 */
import { ApiError } from '../lib/errors';
import { hmacSha256, safeEqual, sha256, toHex } from '../lib/crypto';

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
  allows_write_to_pm?: boolean;
  is_premium?: boolean;
}

/** Допустимый «возраст» подписи и рассинхрон часов. */
const CLOCK_SKEW_SEC = 60;

function invalid(msg: string): ApiError {
  return new ApiError(401, 'telegram_auth_invalid', msg);
}

function checkAuthDate(authDate: number, maxAgeSec: number): void {
  if (!Number.isFinite(authDate) || authDate <= 0) throw invalid('auth_date missing');
  const now = Math.floor(Date.now() / 1000);
  if (authDate > now + CLOCK_SKEW_SEC) throw invalid('auth_date is in the future');
  if (now - authDate > maxAgeSec) throw new ApiError(401, 'telegram_auth_expired', 'Telegram data expired');
}

function dataCheckString(entries: [string, string][]): string {
  return entries
    .filter(([k]) => k !== 'hash')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
}

/** Проверяет строку формата initData (query-string с hash). Возвращает разобранные параметры. */
export async function verifyWebAppSigned(
  raw: string,
  botToken: string,
  maxAgeSec: number,
): Promise<URLSearchParams> {
  const params = new URLSearchParams(raw);
  const hash = params.get('hash');
  if (!hash) throw invalid('hash missing');

  const secret = await hmacSha256('WebAppData', botToken);
  const expected = toHex(await hmacSha256(secret, dataCheckString([...params.entries()])));
  if (!safeEqual(expected, hash.toLowerCase())) throw invalid('bad signature');

  checkAuthDate(Number(params.get('auth_date')), maxAgeSec);
  return params;
}

export interface MiniAppInitData {
  user: TelegramUser;
  authDate: number;
  startParam: string | null;
}

export async function verifyMiniAppInitData(
  initData: string,
  botToken: string,
  maxAgeSec = 24 * 3600,
): Promise<MiniAppInitData> {
  const params = await verifyWebAppSigned(initData, botToken, maxAgeSec);
  const userRaw = params.get('user');
  if (!userRaw) throw invalid('user missing');
  let user: TelegramUser;
  try {
    user = JSON.parse(userRaw) as TelegramUser;
  } catch {
    throw invalid('user is not JSON');
  }
  if (typeof user.id !== 'number') throw invalid('user.id missing');
  return {
    user,
    authDate: Number(params.get('auth_date')),
    startParam: params.get('start_param'),
  };
}

export interface VerifiedContact {
  userId: number;
  phoneNumber: string;
}

/** Ответ WebApp.requestContact() (поле `response`): contact=<json>&auth_date=...&hash=... */
export async function verifyContactResponse(
  response: string,
  botToken: string,
  maxAgeSec = 600,
): Promise<VerifiedContact> {
  const params = await verifyWebAppSigned(response, botToken, maxAgeSec);
  const raw = params.get('contact');
  if (!raw) throw invalid('contact missing');
  const contact = JSON.parse(raw) as { user_id?: number; phone_number?: string };
  if (typeof contact.user_id !== 'number' || !contact.phone_number) throw invalid('contact incomplete');
  return { userId: contact.user_id, phoneNumber: contact.phone_number };
}

/** Данные Login Widget как пришли (значения — строки или числа). */
export type WidgetPayload = Record<string, string | number | undefined>;

export async function verifyLoginWidget(
  data: WidgetPayload,
  botToken: string,
  maxAgeSec = 24 * 3600,
): Promise<TelegramUser> {
  const hash = data.hash;
  if (typeof hash !== 'string') throw invalid('hash missing');

  const entries = Object.entries(data)
    .filter((e): e is [string, string | number] => e[1] !== undefined && e[1] !== null)
    .map(([k, v]) => [k, String(v)] as [string, string]);

  const secret = await sha256(botToken);
  const expected = toHex(await hmacSha256(secret, dataCheckString(entries)));
  if (!safeEqual(expected, hash.toLowerCase())) throw invalid('bad signature');

  checkAuthDate(Number(data.auth_date), maxAgeSec);

  const id = Number(data.id);
  if (!Number.isSafeInteger(id)) throw invalid('id missing');
  return {
    id,
    first_name: String(data.first_name ?? ''),
    last_name: data.last_name !== undefined ? String(data.last_name) : undefined,
    username: data.username !== undefined ? String(data.username) : undefined,
    photo_url: data.photo_url !== undefined ? String(data.photo_url) : undefined,
  };
}
