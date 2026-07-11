import { z } from 'zod';
import { McpErrorPayloadSchema } from '../contracts/index.js';
import { toAppError } from '../errors/app-error.js';

export function successResult<T extends z.ZodType<Record<string, unknown>>>(schema: T, data: z.input<T>) {
  const parsed = schema.parse(data);
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(parsed) }],
    structuredContent: parsed
  };
}

export function errorResult(error: unknown) {
  const appError = toAppError(error);
  const payload = McpErrorPayloadSchema.parse({
    ok: false,
    error: {
      code: appError.code,
      message: appError.code === 'INTERNAL_ERROR' ? 'Unexpected internal error' : appError.message,
      details: appError.code === 'INTERNAL_ERROR' ? null : appError.details ?? null
    }
  });
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload
  };
}
