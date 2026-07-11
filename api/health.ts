import type { Request, Response } from 'express';
import { env } from '../src/config/env.js';

export default function handler(_req: Request, res: Response): void {
  res.status(200).json({
    status: 'ok',
    service: 'business-assistant-mcp',
    version: '0.1.0',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString()
  });
}
