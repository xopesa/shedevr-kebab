// Минимальный клиент Telegram Bot API на fetch (без зависимостей — Worker остаётся маленьким).

export class TelegramApiError extends Error {
  constructor(
    readonly method: string,
    readonly code: number,
    readonly description: string,
  ) {
    super(`Telegram ${method} failed: ${code} ${description}`);
  }
  /** Пользователь заблокировал бота / удалил аккаунт — писать ему больше нельзя. */
  get isBlockedByUser(): boolean {
    return this.code === 403;
  }
}

export async function tg<T = unknown>(token: string, method: string, payload: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => null)) as
    | { ok: true; result: T }
    | { ok: false; error_code: number; description: string }
    | null;
  if (!data) throw new TelegramApiError(method, res.status, 'bad response');
  if (!data.ok) throw new TelegramApiError(method, data.error_code, data.description);
  return data.result;
}

export type InlineButton =
  | { text: string; web_app: { url: string } }
  | { text: string; url: string }
  | { text: string; callback_data: string };

export const inlineKeyboard = (rows: InlineButton[][]) => ({ inline_keyboard: rows });

/** HTML parse_mode: экранируем пользовательский текст. */
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Кнопка, открывающая сайт как Mini App. Telegram принимает web_app только по https —
 * при локальной разработке (http://localhost) отдаём обычную ссылку.
 */
export function appButton(text: string, url: string): InlineButton {
  return url.startsWith('https://') ? { text, web_app: { url } } : { text, url };
}

// Нужные нам поля Update (полная схема не нужна)
export interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface TgMessage {
  message_id: number;
  from?: TgUser;
  chat: { id: number; type: 'private' | 'group' | 'supergroup' | 'channel' };
  text?: string;
  contact?: { phone_number: string; first_name: string; user_id?: number };
}

export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: TgUser; data?: string; message?: TgMessage };
  my_chat_member?: {
    chat: { id: number; type: string };
    from: TgUser;
    new_chat_member: { status: 'member' | 'kicked' | 'left' | 'administrator' | 'creator' | 'restricted' };
  };
}
