import type { Request, Response } from 'express';
import { handleMcpRequest } from '../src/http/mcp-handler.js';

export default async function handler(req: Request, res: Response): Promise<void> {
  await handleMcpRequest(req, res);
}
