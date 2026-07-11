import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import type { RequestContext } from '../types/domain.js';
import { extractBearerToken, safeEqual } from '../utils/security.js';
import { AuthService } from './auth-service.js';

const authService = new AuthService();

function header(req: Request, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

export async function buildRequestContext(req: Request): Promise<RequestContext> {
  const serviceKey = header(req, 'x-internal-service-key');
  if (!serviceKey || !safeEqual(serviceKey, env.MCP_INTERNAL_SERVICE_KEY)) {
    throw new AppError('UNAUTHORIZED', 'Invalid internal service credential', 401);
  }

  const authToken = extractBearerToken(header(req, 'authorization'));
  const user = authToken ? await authService.authenticate(authToken) : undefined;
  const widgetKey = header(req, 'x-widget-key');
  const clientOrigin = header(req, 'x-client-origin');

  return {
    requestId: header(req, 'x-request-id') ?? randomUUID(),
    ...(widgetKey ? { widgetKey } : {}),
    ...(clientOrigin ? { clientOrigin } : {}),
    ...(authToken ? { authToken } : {}),
    ...(user ? { user } : {})
  };
}
