import { cors } from 'hono/cors';
import type { AppEnv } from '../env';
import { createMiddleware } from 'hono/factory';

/**
 * CORS_ORIGINS: список через запятую. Поддерживается шаблон поддомена:
 *   https://*.shedevr-web.pages.dev  → любой превью-деплой Pages (один уровень поддомена).
 */
export function isAllowedOrigin(origin: string, allowList: string): boolean {
  for (const raw of allowList.split(',')) {
    const pattern = raw.trim().replace(/\/+$/, '');
    if (!pattern) continue;
    if (pattern === origin) return true;
    const star = pattern.indexOf('://*.');
    if (star !== -1) {
      const scheme = pattern.slice(0, star);
      const suffix = pattern.slice(star + 4); // ".shedevr-web.pages.dev"
      const prefix = `${scheme}://`;
      if (origin.startsWith(prefix) && origin.endsWith(suffix)) {
        const sub = origin.slice(prefix.length, origin.length - suffix.length);
        if (/^[a-z0-9-]+$/i.test(sub)) return true;
      }
    }
  }
  return false;
}

export const corsMiddleware = createMiddleware<AppEnv>((c, next) =>
  cors({
    origin: (origin) => (origin && isAllowedOrigin(origin, c.env.CORS_ORIGINS) ? origin : null),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Client'],
    maxAge: 86400,
  })(c, next),
);
