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

const commands = [
  ['start', 'Boshlash'],
  ['menu', 'Menyu va buyurtma'],
  ['orders', 'Buyurtmalarim'],
  ['contacts', 'Manzil va telefon'],
];
await call('setMyCommands', { commands: commands.map(([command, description]) => ({ command, description })) });

await call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Menyu', web_app: { url: `${WEB_URL}/menu` } } });

await call('setMyShortDescription', { short_description: "Pitsa, lavash, donar, burger, KFC — Mirbozor. Yetkazib berish bepul 🍕" });
await call('setMyDescription', {
  description: "Shedevr Kebab 🔥\nMirbozordagi pitsa, lavash, donar, burger va KFC.\nMirbozor ichida yetkazib berish bepul.\n«Boshlash» ni bosing va Telegram ichida buyurtma bering.",
});

// Русские версии команд и описаний больше не используются — удаляем, чтобы всем показывался узбекский
await call('deleteMyCommands', { language_code: 'ru' });
await call('setMyDescription', { description: '', language_code: 'ru' });
await call('setMyShortDescription', { short_description: '', language_code: 'ru' });

console.log(await call('getWebhookInfo'));
