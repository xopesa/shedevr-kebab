import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Режимы:
 *   (по умолчанию)  витрина               → dist/        (shedevr-web.pages.dev)
 *   --mode admin    админ-панель, прод API → dist-admin/  (shedevr-admin.pages.dev)
 *   --mode admindev админ-панель, локальный API (npm run dev:admin)
 */
export default defineConfig(({ mode }) => {
  const admin = mode.startsWith('admin');
  return {
    plugins: [react(), tailwindcss(), ...(admin ? [adminHtml()] : [])],
    server: { port: admin ? 5174 : 5173 },
    build: { outDir: admin ? 'dist-admin' : 'dist' },
  };
});

/** Админке не нужны SEO/OG-теги и Telegram SDK; поисковикам — не индексировать. */
function adminHtml(): Plugin {
  return {
    name: 'admin-html',
    transformIndexHtml(html) {
      return html
        .replace(/<title>.*?<\/title>/, '<title>Shedevr Kebab — Admin</title>\n    <meta name="robots" content="noindex, nofollow" />')
        .replace(/\s*<meta (name="description"|property="og:[^"]+"|name="twitter:card")[^>]*>/g, '')
        .replace(/\s*<!-- Официальный Telegram[^>]*-->\s*<script src="https:\/\/telegram\.org[^"]+"><\/script>/, '');
    },
  };
}
