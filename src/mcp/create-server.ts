import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { RequestContext } from '../types/domain.js';
import { registerTools } from '../tools/register-tools.js';

export function createBusinessMcpServer(context: RequestContext): McpServer {
  const server = new McpServer(
    {
      name: 'business-assistant-mcp',
      version: '0.1.0'
    },
    {
      capabilities: {
        tools: {},
        logging: {}
      }
    }
  );

  registerTools(server, context);
  return server;
}
