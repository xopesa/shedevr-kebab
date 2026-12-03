import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Ошибка с машинным кодом — фронт показывает перевод по `code`. */
export class ApiError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

export const unauthorized = (msg = 'Authentication required') =>
  new ApiError(401, 'unauthorized', msg);
export const forbidden = (msg = 'Access denied') => new ApiError(403, 'forbidden', msg);
export const badRequest = (code: string, msg?: string) => new ApiError(400, code, msg);
export const notFound = (msg = 'Not found') => new ApiError(404, 'not_found', msg);
