import { defineConfig } from 'drizzle-kit';

// Только генерация SQL-миграций из схемы. Применение — через `wrangler d1 migrations apply`.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './migrations',
});
