/**
 * Начальное наполнение D1 реальными данными Shedevr Kebab (Mirbozor).
 *
 *   npm run db:seed:local                 — пустая локальная база: заведение, зоны, настройки, меню, фото
 *   npm run db:seed:remote                — то же для прода
 *   node seed/seed.ts --remote --reset    — ПЕРЕЗАПИСАТЬ данные заведения, зоны доставки и всё меню
 *                                           (заказы не трогаются: в них сохранены снимки названий и цен)
 *   ... --no-images                       — не загружать фото в R2
 *
 * Без --reset скрипт идемпотентен: существующие строки не меняются (правки из админки не затираются).
 * Запуск: Node 24+ выполняет .ts напрямую (type stripping), зависимостей нет.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// ─── Данные заведения ───────────────────────────────────────────────────────

const CAFE = {
  name: 'Shedevr Kebab',
  slug: 'mirbozor',
  address: 'Mirbozor, Samarqand viloyati',
  phone: '+998943070550', // +998 94 307 05 50
  pickupEtaMinutes: 20,
  minOrderAmount: 0,
  /** Ежедневно, closes < opens = работа через полночь. Уточнить у владельца. */
  hours: { opens: '10:00', closes: '02:00' },
};

const ZONES = [
  { name: 'Mirbozor ichida', fee: 0, negotiable: false, note: null, eta: 30 },
  {
    name: 'Mirbozor tashqarisiga',
    fee: 0,
    negotiable: true,
    note: "Kelishilgan holda (50x50) — narx operator bilan telefon orqali kelishiladi",
    eta: 60,
  },
];

/** Вход в админ-панель по умолчанию (shedevr-admin.pages.dev). Сменить после первого входа! */
const DEFAULT_ADMIN = { username: 'admin', password: 'admin', displayName: 'Administrator' };

const SETTINGS: Record<string, unknown> = {
  'cafe.name': CAFE.name,
  'payment.methods': ['cash', 'card_transfer'],
  // Реквизиты карты — заглушка, владелец вводит свои (в --reset не перезаписываются)
  'payment.card': { number: '8600 0000 0000 0000', holder: 'FAMILIYA ISM', bank: 'Uzcard' },
};
const SETTINGS_KEEP_ON_RESET = new Set(['payment.card']);

// ─── Меню ───────────────────────────────────────────────────────────────────
// Цена блюда = минимальный размер; остальные размеры — надбавка в группе модификаторов.

type Option = [name: string, delta: number];
interface Group {
  key: string;
  name: string;
  internal: string;
  required: boolean;
  options: Option[];
}

const GROUPS: Group[] = [
  { key: 'pizza', name: "O'lchami", internal: 'Pitsa: Kichik / Katta (+20 000)', required: true, options: [['Kichik', 0], ['Katta', 20000]] },
  { key: 'size3', name: "O'lchami", internal: "Lavash/Donar: Kichik / O'rtacha / Katta", required: true, options: [['Kichik', 0], ["O'rtacha", 5000], ['Katta', 10000]] },
  { key: 'std5', name: "O'lchami", internal: 'Standart / Katta (+5 000)', required: true, options: [['Standart', 0], ['Katta', 5000]] },
  { key: 'std10', name: "O'lchami", internal: 'Standart / Katta (+10 000)', required: true, options: [['Standart', 0], ['Katta', 10000]] },
  { key: 'small5', name: "O'lchami", internal: 'Kichik / Katta (+5 000)', required: true, options: [['Kichik', 0], ['Katta', 5000]] },
  { key: 'portion10', name: 'Porsiya', internal: 'KFC: Kichik / Katta (+10 000)', required: true, options: [['Kichik', 0], ['Katta', 10000]] },
  { key: 'tea', name: 'Hajmi', internal: 'Limon choy: Bakal / Choynak', required: true, options: [['Bakal', 0], ['Choynak', 5000]] },
  { key: 'cheese', name: "Qo'shimcha", internal: 'Burger: Sir +3 000', required: false, options: [['Sir', 3000]] },
];

interface Item {
  slug: string;
  name: string;
  price: number;
  groups?: string[];
  image?: string;
  tags?: string[];
}
interface Category {
  slug: string;
  name: string;
  icon: string;
  image?: string;
  items: Item[];
}

// image — файл из seed/images (без .webp); без фото блюдо показывает фото категории
const MENU: Category[] = [
  {
    slug: 'pitsa',
    name: 'Pitsa',
    icon: '🍕',
    image: 'pizza-pepperoni',
    items: [
      { slug: 'pepperoni', name: 'Pepperoni', price: 68000, groups: ['pizza'], image: 'pizza-pepperoni', tags: ['hit'] },
      // На флаере слово засвечено — уточнить у владельца
      { slug: 'tovuqli-pitsa', name: 'Tovuqli pitsa', price: 68000, groups: ['pizza'], image: 'pizza' },
      { slug: 'margarita', name: 'Margarita', price: 58000, groups: ['pizza'], image: 'pizza' },
      { slug: 'indeyka', name: 'Indeyka', price: 68000, groups: ['pizza'], image: 'pizza' },
      { slug: 'assorti-tort-sezon', name: "Assorti to'rt sezon", price: 88000, groups: ['pizza'], image: 'pizza-pepperoni' },
      { slug: 'goshtli-pitsa', name: "Go'shtli pitsa", price: 88000, groups: ['pizza'], image: 'pizza' },
    ],
  },
  {
    slug: 'fastfud',
    name: 'Fastfud',
    icon: '🌯',
    image: 'lavash',
    items: [
      { slug: 'lavash', name: 'Lavash', price: 30000, groups: ['size3'], image: 'lavash', tags: ['hit'] },
      { slug: 'donar', name: 'Donar', price: 30000, groups: ['size3'], image: 'donar' },
      { slug: 'xaggi', name: 'Xaggi', price: 35000, groups: ['std5'] },
      { slug: 'burger', name: 'Burger', price: 30000, groups: ['std10', 'cheese'], image: 'burger' },
      { slug: 'barbekyu', name: 'Barbekyu', price: 40000, image: 'burger-double' },
      { slug: 'longer', name: 'Longer', price: 30000, groups: ['small5'], image: 'hotdog-2' },
      { slug: 'hotdog', name: 'Hotdog', price: 15000, groups: ['std5'], image: 'hotdog' },
    ],
  },
  {
    slug: 'kfc',
    name: 'KFC',
    icon: '🍗',
    image: 'kfc-wings',
    items: [
      { slug: 'kfc-qanotcha', name: 'KFC Qanotcha', price: 25000, groups: ['portion10'], image: 'kfc-wings' },
      { slug: 'kfc-file', name: 'KFC File', price: 35000, groups: ['portion10'], image: 'kfc-fillet' },
    ],
  },
  {
    slug: 'ichimliklar',
    name: 'Ichimliklar',
    icon: '☕',
    image: 'tea',
    items: [
      { slug: 'qora-choy', name: 'Qora choy', price: 0, image: 'tea' },
      { slug: 'kok-choy', name: "Ko'k choy", price: 0, image: 'tea' },
      { slug: 'limon-choy', name: 'Limon choy', price: 5000, groups: ['tea'], image: 'tea' },
      { slug: 'qora-kofe', name: 'Qora kofe', price: 5000, image: 'coffee' },
      { slug: 'molochniy-kofe', name: 'Molochniy kofe', price: 5000, image: 'coffee' },
    ],
  },
];

// ─── SQL ────────────────────────────────────────────────────────────────────

const args = new Set(process.argv.slice(2));
const mode = args.has('--remote') ? '--remote' : args.has('--local') ? '--local' : null;
if (!mode) {
  console.error('usage: node seed/seed.ts --local|--remote [--reset] [--no-images]');
  process.exit(1);
}
const reset = args.has('--reset');
const withImages = !args.has('--no-images');

const here = dirname(fileURLToPath(import.meta.url));
const apiDir = join(here, '..');
const imagesDir = join(here, 'images');
const IMAGE_PREFIX = 'menu';

const q = (v: string | null) => (v === null ? 'NULL' : `'${v.replace(/'/g, "''")}'`);
const json = (v: unknown) => q(JSON.stringify(v));
const loc = (uz: string) => json({ uz });
const imageKey = (name?: string) => (name && existsSync(join(imagesDir, `${name}.webp`)) ? `${IMAGE_PREFIX}/${name}.webp` : null);

const sql: string[] = [];

if (reset) {
  // Порядок важен: блюда → категории (FK restrict); модификаторы/связи удаляются каскадом
  sql.push(
    'DELETE FROM menu_items;',
    'DELETE FROM categories;',
    'DELETE FROM modifier_groups;',
    'DELETE FROM delivery_zones WHERE location_id = 1;',
    'DELETE FROM working_hours WHERE location_id = 1;',
  );
}

sql.push(
  `INSERT INTO locations (id, slug, name, address, phone, pickup_eta_minutes, min_order_amount, delivery_enabled, pickup_enabled)
VALUES (1, ${q(CAFE.slug)}, ${loc(CAFE.name)}, ${q(CAFE.address)}, ${q(CAFE.phone)}, ${CAFE.pickupEtaMinutes}, ${CAFE.minOrderAmount}, 1, 1)
ON CONFLICT(id) DO ${
    reset
      ? `UPDATE SET slug = excluded.slug, name = excluded.name, address = excluded.address, phone = excluded.phone,
  pickup_eta_minutes = excluded.pickup_eta_minutes, min_order_amount = excluded.min_order_amount`
      : 'NOTHING'
  };`,
);

sql.push(
  `INSERT INTO working_hours (location_id, weekday, opens_at, closes_at)
SELECT 1, d.value, ${q(CAFE.hours.opens)}, ${q(CAFE.hours.closes)} FROM json_each('[0,1,2,3,4,5,6]') AS d
WHERE NOT EXISTS (SELECT 1 FROM working_hours WHERE location_id = 1);`,
);

ZONES.forEach((z, i) => {
  sql.push(
    `INSERT INTO delivery_zones (location_id, name, type, delivery_fee, fee_negotiable, note, eta_minutes, priority)
SELECT 1, ${q(z.name)}, 'manual', ${z.fee}, ${z.negotiable ? 1 : 0}, ${q(z.note)}, ${z.eta}, ${i}
WHERE NOT EXISTS (SELECT 1 FROM delivery_zones WHERE location_id = 1 AND name = ${q(z.name)});`,
  );
});

// Учётная запись админ-панели по умолчанию — только если владельца ещё нет.
// Пароль меняется в админке («Profil»); пока он стандартный — там висит предупреждение.
{
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(DEFAULT_ADMIN.password, salt, 100_000, 32, 'sha256');
  const stored = `pbkdf2$100000$${salt.toString('base64')}$${hash.toString('base64')}`;
  sql.push(
    `INSERT INTO staff_members (username, password_hash, display_name, role, must_change_password)
SELECT ${q(DEFAULT_ADMIN.username)}, ${q(stored)}, ${q(DEFAULT_ADMIN.displayName)}, 'owner', 1
WHERE NOT EXISTS (SELECT 1 FROM staff_members WHERE role = 'owner' OR username = ${q(DEFAULT_ADMIN.username)});`,
  );
}

for (const [key, value] of Object.entries(SETTINGS)) {
  const overwrite = reset && !SETTINGS_KEEP_ON_RESET.has(key);
  sql.push(
    `INSERT INTO settings (key, value) VALUES (${q(key)}, ${json(value)})
ON CONFLICT(key) DO ${overwrite ? 'UPDATE SET value = excluded.value' : 'NOTHING'};`,
  );
}

// Меню вставляем, только если его ещё нет (или после --reset) — проверка ниже
const groupIdx = new Map(GROUPS.map((g, i) => [g.key, i + 1]));
const insertsMenu: string[] = [];

GROUPS.forEach((g, gi) => {
  const id = gi + 1;
  insertsMenu.push(
    `INSERT INTO modifier_groups (id, name, internal_name, selection, min_select, max_select, sort_order)
VALUES (${id}, ${loc(g.name)}, ${q(g.internal)}, ${g.required ? "'single'" : "'multiple'"}, ${g.required ? 1 : 0}, 1, ${id * 10});`,
  );
  g.options.forEach(([name, delta], oi) => {
    insertsMenu.push(
      `INSERT INTO modifiers (group_id, name, price_delta, is_default, sort_order)
VALUES (${id}, ${loc(name)}, ${delta}, ${g.required && oi === 0 ? 1 : 0}, ${(oi + 1) * 10});`,
    );
  });
});

let itemId = 0;
MENU.forEach((c, ci) => {
  const catId = ci + 1;
  insertsMenu.push(
    `INSERT INTO categories (id, slug, name, icon, image_key, sort_order)
VALUES (${catId}, ${q(c.slug)}, ${loc(c.name)}, ${q(c.icon)}, ${q(imageKey(c.image))}, ${catId * 10});`,
  );
  c.items.forEach((it, ii) => {
    itemId++;
    insertsMenu.push(
      `INSERT INTO menu_items (id, category_id, slug, name, price, image_key, tags, sort_order)
VALUES (${itemId}, ${catId}, ${q(it.slug)}, ${loc(it.name)}, ${it.price}, ${q(imageKey(it.image))}, ${json(it.tags ?? [])}, ${(ii + 1) * 10});`,
    );
    (it.groups ?? []).forEach((gk, gi) => {
      const gid = groupIdx.get(gk);
      if (!gid) throw new Error(`unknown modifier group ${gk} in ${it.slug}`);
      insertsMenu.push(
        `INSERT INTO menu_item_modifier_groups (menu_item_id, group_id, sort_order) VALUES (${itemId}, ${gid}, ${(gi + 1) * 10});`,
      );
    });
  });
});

// D1 выполняет файл целиком; «меню уже есть» проверяем отдельным запросом
// wrangler запускаем через node напрямую (без shell — аргументы с пробелами не ломаются)
const wranglerJs = join(dirname(createRequire(import.meta.url).resolve('wrangler/package.json')), 'bin', 'wrangler.js');
const wrangler = (a: string[]) =>
  execFileSync(process.execPath, [wranglerJs, ...a], { cwd: apiDir, stdio: ['ignore', 'pipe', 'inherit'] }).toString();

const menuExists = (() => {
  if (reset) return false;
  const out = wrangler(['d1', 'execute', 'DB', mode, '--json', '--command', `SELECT count(*) AS n FROM menu_items`]);
  return (JSON.parse(out)[0]?.results?.[0]?.n ?? 0) > 0;
})();

if (withImages) {
  const files = new Set([...MENU.map((c) => c.image), ...MENU.flatMap((c) => c.items.map((i) => i.image))].filter(Boolean) as string[]);
  for (const f of files) {
    if (!existsSync(join(imagesDir, `${f}.webp`))) {
      console.warn(`! нет файла seed/images/${f}.webp — блюдо покажет фото категории`);
      continue;
    }
    wrangler(['r2', 'object', 'put', `shedevr-media/${IMAGE_PREFIX}/${f}.webp`, '--file', join('seed', 'images', `${f}.webp`), '--content-type', 'image/webp', mode]);
    console.log('  фото →', `${IMAGE_PREFIX}/${f}.webp`);
  }
}

const all = [...sql, ...(menuExists ? [] : insertsMenu)];
const file = join(mkdtempSync(join(tmpdir(), 'shedevr-seed-')), 'seed.sql');
writeFileSync(file, all.join('\n') + '\n');
wrangler(['d1', 'execute', 'DB', mode, `--file=${file}`]);

console.log(
  `✓ ${mode.slice(2)}: заведение, ${ZONES.length} зоны доставки, настройки` +
    (menuExists ? ' (меню уже есть — не тронуто; для замены: --reset)' : `, меню: ${MENU.length} категорий, ${itemId} блюд, ${GROUPS.length} групп модификаторов`),
);
