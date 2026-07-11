import { toAppError } from '../errors/app-error.js';

export function successResult<T extends object>(data: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
    structuredContent: data as Record<string, unknown>
  };
}

export function errorResult(error: unknown) {
  const appError = toAppError(error);
  const payload = {
    ok: false,
    error: {
      code: appError.code,
      message: appError.message,
      details: appError.details ?? null
    }
  };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload
  };
}
