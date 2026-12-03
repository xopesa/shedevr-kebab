import type { StaffRole } from '@shedevr/shared';
import type { Db } from './db/client';

/** Биндинги и переменные из wrangler.toml + секреты. */
export interface Env {
  // Биндинги
  DB: D1Database;
  MEDIA: R2Bucket;

  // [vars]
  APP_ENV: 'production' | 'development';
  DEFAULT_LOCALE: string;
  TIMEZONE: string;
  WEB_APP_URL: string;
  CORS_ORIGINS: string;
  BOT_USERNAME: string;
  SESSION_TTL_SEC: string;

  // Секреты
  BOT_TOKEN: string;
  BOT_WEBHOOK_SECRET: string;
  JWT_SECRET: string;
  OWNER_TELEGRAM_ID?: string;
}

/** Кто сделал запрос (из JWT). */
export interface AuthContext {
  userId: number;
  telegramId: number;
}

/** Сотрудник — подгружается из БД в requireStaff (роль не берётся из токена, чтобы увольнение действовало сразу). */
export interface StaffContext {
  id: number;
  role: StaffRole;
  locationId: number | null;
  displayName: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    db: Db;
    auth: AuthContext | undefined;
    staff: StaffContext | undefined;
  };
};
