import { lt } from 'drizzle-orm';
import { createDb } from './db/client';
import { telegramUpdates } from './db/schema';
import type { Env } from './env';

/** Ежедневная уборка (см. [triggers] в wrangler.toml). */
export async function runScheduled(env: Env): Promise<void> {
  const db = createDb(env.DB);
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 3600 * 1000);
  await db.delete(telegramUpdates).where(lt(telegramUpdates.receivedAt, twoDaysAgo));
}
