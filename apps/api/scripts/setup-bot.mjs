// Настройка бота в Telegram: webhook, кнопка меню (Mini App), команды, описание.
//   node scripts/setup-bot.mjs            — прод (Worker + Pages из wrangler.toml)
//   node scripts/setup-bot.mjs --rotate   — плюс новый BOT_WEBHOOK_SECRET (wrangler secret put)
// Токен берётся из BOT_TOKEN в окружении или из .dev.vars (в git не попадает).
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const API_URL = 'https://shedevr-api.gapir-web.workers.dev';
const WEB_URL = 'https://shedevr-web.pages.dev';

const devVars = Object.fromEntries(
  readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const token = process.env.BOT_TOKEN || devVars.BOT_TOKEN;
if (!token) throw new Error('BOT_TOKEN не найден');

async function call(method, payload = {}) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  console.log(`✓ ${method}`);
  return data.result;
}

let secret = process.env.BOT_WEBHOOK_SECRET;
if (!secret || process.argv.includes('--rotate')) {
  secret = randomBytes(32).toString('hex');
  execSync('npx wrangler secret put BOT_WEBHOOK_SECRET', { input: secret, stdio: ['pipe', 'inherit', 'inherit'] });
}

await call('setWebhook', {
  url: `${API_URL}/telegram/webhook`,
  secret_token: secret,
  allowed_updates: ['message', 'callback_query', 'my_chat_member'],
  max_connections: 40,
});

const commands = {
  uz: [
    ['start', 'Boshlash'],
    ['menu', 'Menyu va buyurtma'],
    ['orders', 'Buyurtmalarim'],
    ['contacts', 'Manzil va telefon'],
  ],
  ru: [
    ['start', 'Начать'],
    ['menu', 'Меню и заказ'],
    ['orders', 'Мои заказы'],
    ['contacts', 'Адрес и телефон'],
  ],
};
for (const [lang, list] of Object.entries(commands)) {
  await call('setMyCommands', {
    commands: list.map(([command, description]) => ({ command, description })),
    ...(lang === 'uz' ? {} : { language_code: lang }),
  });
}

await call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Menyu', web_app: { url: `${WEB_URL}/menu` } } });

await call('setMyShortDescription', { short_description: 'Lavash, burger, hot-dog, pitsa — yetkazib berish va olib ketish 🍔' });
await call('setMyShortDescription', { short_description: 'Лаваш, бургеры, хот-доги, пицца — доставка и самовывоз 🍔', language_code: 'ru' });
await call('setMyDescription', {
  description: "Shedevr Kebab 🔥\nMazali lavash, burger, hot-dog va pitsa.\n«Boshlash» ni bosing va Telegram ichida buyurtma bering.",
});
await call('setMyDescription', {
  description: 'Shedevr Kebab 🔥\nВкусный лаваш, бургеры, хот-доги и пицца.\nНажмите «Начать» и закажите прямо в Telegram.',
  language_code: 'ru',
});

console.log(await call('getWebhookInfo'));
