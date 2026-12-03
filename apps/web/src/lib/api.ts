import type { ApiErrorBody } from '@shedevr/shared';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

/** AuthProvider подписывается, чтобы разлогинить при 401. */
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  onUnauthorized = fn;
}

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; form?: FormData; headers?: Record<string, string> } = {},
): Promise<T> {
  const headers: Record<string, string> = { ...init.headers };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const hasBody = init.body !== undefined || init.form !== undefined;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method: init.method ?? (hasBody ? 'POST' : 'GET'),
      headers,
      // FormData — браузер сам ставит multipart Content-Type с boundary
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    });
  } catch {
    throw new ApiRequestError(0, 'network', 'Network error');
  }

  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;

  let code = 'generic';
  let message = res.statusText;
  try {
    const body = (await res.json()) as ApiErrorBody;
    code = body.error.code;
    message = body.error.message;
  } catch {
    /* не JSON */
  }
  if (res.status === 401 && authToken) onUnauthorized?.();
  throw new ApiRequestError(res.status, code, message);
}
