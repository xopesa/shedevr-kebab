import type { UploadResponse } from '@shedevr/shared';
import { api } from './api';

const MAX_W = 1200;
const MAX_H = 900;

/**
 * Сжимает фото в браузере (WebP, до 1200×900) и загружает в R2 через /admin/menu/upload.
 * Фото с телефона (5–10 МБ) превращается в ~100–200 КБ — меню грузится быстро даже на 3G.
 */
export async function uploadMenuPhoto(file: File): Promise<UploadResponse> {
  const blob = await compress(file).catch(() => file);
  const form = new FormData();
  form.append('file', blob, 'photo.webp');
  return api<UploadResponse>('/admin/menu/upload', { form });
}

async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_W / bitmap.width, MAX_H / bitmap.height);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  // Safari старых версий не умеет WebP в canvas — отдаёт PNG; тогда JPEG
  if (out && out.type === 'image/webp') return out;
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!jpeg) throw new Error('compress failed');
  return jpeg;
}
