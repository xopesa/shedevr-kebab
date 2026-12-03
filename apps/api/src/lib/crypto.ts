// WebCrypto-хелперы (работают в Workers без node:crypto).

const enc = new TextEncoder();

type KeyInput = string | ArrayBuffer | Uint8Array;

function toBytes(input: KeyInput): Uint8Array {
  if (typeof input === 'string') return enc.encode(input);
  return input instanceof Uint8Array ? input : new Uint8Array(input);
}

export async function hmacSha256(key: KeyInput, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    toBytes(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', cryptoKey, enc.encode(data));
}

export async function sha256(data: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest('SHA-256', enc.encode(data));
}

export function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Сравнение за постоянное время (crypto.subtle.timingSafeEqual — расширение Cloudflare Workers). */
export function safeEqual(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.byteLength !== bb.byteLength) return false;
  return crypto.subtle.timingSafeEqual(ab, bb);
}
