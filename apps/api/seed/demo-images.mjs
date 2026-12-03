/**
 * Загружает демо-фото (seed/images/*.webp) в R2 и привязывает их к демо-меню.
 *   node seed/demo-images.mjs --local    (для wrangler dev)
 *   node seed/demo-images.mjs --remote   (прод)
 * Привязка делается только там, где image_key ещё пустой — настоящие фото не затираются.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const mode = process.argv[2];
if (mode !== '--local' && mode !== '--remote') {
  console.error('usage: node seed/demo-images.mjs --local|--remote');
  process.exit(1);
}
const here = dirname(fileURLToPath(import.meta.url));
const apiDir = join(here, '..');
const BUCKET = 'shedevr-media';
const wrangler = (args) =>
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['wrangler', ...args], {
    cwd: apiDir,
    stdio: ['ignore', 'pipe', 'inherit'],
    shell: process.platform === 'win32',
  }).toString();

for (const f of readdirSync(join(here, 'images')).filter((x) => x.endsWith('.webp'))) {
  wrangler(['r2', 'object', 'put', `${BUCKET}/demo/${f}`, '--file', join('seed', 'images', f), '--content-type', 'image/webp', mode]);
  console.log('uploaded', f);
}

const categories = { 1: 'lavash', 2: 'burger', 3: 'hotdog', 4: 'pizza-pepperoni', 5: 'combo', 6: 'fries', 7: 'drink', 8: 'sauce' };
const items = {
  1: 'lavash', 2: 'lavash', 3: 'lavash', 4: 'lavash',
  5: 'burger', 6: 'burger', 7: 'burger-double',
  8: 'hotdog', 9: 'hotdog-2',
  10: 'pizza', 11: 'pizza-pepperoni', 12: 'pizza',
  13: 'lavash', 14: 'combo',
  15: 'fries', 18: 'drink',
  22: 'sauce', 23: 'sauce', 24: 'sauce',
};
const sql = [
  ...Object.entries(categories).map(([id, n]) => `UPDATE categories SET image_key = 'demo/${n}.webp' WHERE id = ${id} AND image_key IS NULL;`),
  ...Object.entries(items).map(([id, n]) => `UPDATE menu_items SET image_key = 'demo/${n}.webp' WHERE id = ${id} AND image_key IS NULL;`),
].join('\n');
const file = join(mkdtempSync(join(tmpdir(), 'shedevr-')), 'demo-images.sql');
writeFileSync(file, sql);
wrangler(['d1', 'execute', 'DB', mode, `--file=${file}`]);
console.log('linked images in D1', mode);
