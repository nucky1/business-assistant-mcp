import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  MCP_INTERNAL_SERVICE_KEY: z.string().min(32),
  SUPABASE_URL: z.string().url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
  SUPABASE_SECRET_KEY: z.string().min(10),
  MCP_MAX_SEARCH_RESULTS: z.coerce.number().int().min(1).max(20).default(8),
  MCP_DRAFT_TTL_MINUTES: z.coerce.number().int().min(2).max(120).default(15),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  LEADS_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(600_000),
  LEADS_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(10),
  LEAD_MIN_FORM_FILL_MS: z.coerce.number().int().min(0).default(1200),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:3000,http://localhost:6274')
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment configuration is invalid');
}

export const env = {
  ...parsed.data,
  CORS_ALLOWED_ORIGINS: parsed.data.CORS_ALLOWED_ORIGINS.split(',').map(v => v.trim()).filter(Boolean)
};
