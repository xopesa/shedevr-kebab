import { Hono } from 'hono';
import type { MenuResponse } from '@shedevr/shared';
import type { AppEnv } from '../env';
import { loadMenu, loadStoreInfo } from '../services/menu';

/** GET /api/menu — меню + информация о заведении одним запросом (витрина грузит его при старте). */
const menu = new Hono<AppEnv>();

menu.get('/', async (c) => {
  const db = c.get('db');
  const mediaBase = `${new URL(c.req.url).origin}/media`;
  const [store, categories] = await Promise.all([loadStoreInfo(db), loadMenu(db, mediaBase)]);
  c.header('Cache-Control', 'public, max-age=15');
  return c.json<MenuResponse>({ store, categories });
});

export default menu;
