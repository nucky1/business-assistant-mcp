import { createHttpApp } from './http/app.js';
import { env } from './config/env.js';

const app = createHttpApp();

app.listen(env.PORT, '0.0.0.0', error => {
  if (error) {
    console.error(error);
    process.exit(1);
  }
  console.log(`Business Assistant MCP listening on http://localhost:${env.PORT}/mcp`);
});
