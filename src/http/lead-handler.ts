import type { Request, Response } from 'express';
import { ZodError } from 'zod';
import { LeadCreateInputSchema, LeadCreateOutputSchema } from '../contracts/index.js';
import { buildRequestContext } from '../auth/request-context.js';
import { toAppError } from '../errors/app-error.js';
import { LeadService } from '../services/lead-service.js';

const leadService = new LeadService();

function writeLeadError(res: Response, status: number, code: string): void {
  res.status(status).json({
    ok: false,
    error: {
      code,
      message: 'No pudimos registrar la solicitud.'
    }
  });
}

export async function handleLeadRequest(req: Request, res: Response): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    writeLeadError(res, 405, 'INVALID_LEAD');
    return;
  }

  try {
    const context = await buildRequestContext(req);
    const parsedBody = LeadCreateInputSchema.parse(req.body);
    const result = await leadService.create(context, parsedBody);
    res.status(201).json(LeadCreateOutputSchema.parse(result));
  } catch (error) {
    if (error instanceof ZodError) {
      writeLeadError(res, 400, 'INVALID_LEAD');
      return;
    }

    const appError = toAppError(error);

    if (res.headersSent) {
      return;
    }

    if (appError.code === 'UNAUTHORIZED') {
      writeLeadError(res, 401, 'UNAUTHORIZED');
      return;
    }
    if (appError.code === 'ORIGIN_NOT_ALLOWED') {
      writeLeadError(res, 403, 'ORIGIN_NOT_ALLOWED');
      return;
    }
    if (appError.code === 'RATE_LIMITED') {
      writeLeadError(res, 429, 'RATE_LIMITED');
      return;
    }
    if (appError.code === 'INVALID_LEAD' || appError.code === 'INVALID_INPUT' || appError.code === 'NOT_FOUND') {
      writeLeadError(res, 400, 'INVALID_LEAD');
      return;
    }

    writeLeadError(res, 500, 'INTERNAL_ERROR');
  }
}
