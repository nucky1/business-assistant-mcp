import type { Request, Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { buildRequestContext } from '../auth/request-context.js';
import { toAppError } from '../errors/app-error.js';
import { createBusinessMcpServer } from '../mcp/create-server.js';

function writeJsonRpcError(res: Response, status: number, code: number, message: string): void {
  res.status(status).json({
    jsonrpc: '2.0',
    error: { code, message },
    id: null
  });
}

export async function handleMcpRequest(req: Request, res: Response): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    writeJsonRpcError(res, 405, -32000, 'Method not allowed');
    return;
  }

  let transport: StreamableHTTPServerTransport | undefined;
  let server: ReturnType<typeof createBusinessMcpServer> | undefined;

  try {
    const context = await buildRequestContext(req);
    server = createBusinessMcpServer(context);
    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    const appError = toAppError(error);
    if (!res.headersSent) {
      const jsonRpcCode = appError.statusCode === 401
        ? -32001
        : appError.statusCode === 403
          ? -32003
          : -32603;
      writeJsonRpcError(res, appError.statusCode, jsonRpcCode, appError.message);
    }
  } finally {
    await transport?.close().catch(() => undefined);
    await server?.close().catch(() => undefined);
  }
}
