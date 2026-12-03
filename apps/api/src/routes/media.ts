import { Hono } from 'hono';
import type { AppEnv } from '../env';

/**
 * GET /media/<key> — отдача фото из R2. Ключи неизменяемые (новое фото = новый ключ),
 * поэтому кешируем «навсегда» и на CDN, и в браузере.
 */
const media = new Hono<AppEnv>();

media.get('/*', async (c) => {
  const key = decodeURIComponent(c.req.path.replace(/^\/media\//, ''));
  if (!key || key.includes('..')) return c.notFound();

  const obj = await c.env.MEDIA.get(key);
  if (!obj) return c.notFound();

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('ETag', obj.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('Access-Control-Allow-Origin', '*');
  return new Response(obj.body, { headers });
});

export default media;
