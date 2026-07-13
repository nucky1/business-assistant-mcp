import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import type { Request } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from '../config/env.js';
import { handleLeadRequest } from './lead-handler.js';
import { handleMcpRequest } from './mcp-handler.js';

export function createHttpApp() {
  const app = express();
  const leadRateLimit = rateLimit({
    windowMs: env.LEADS_RATE_LIMIT_WINDOW_MS,
    limit: env.LEADS_RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator(req: Request) {
      return req.header('x-widget-key') ?? 'unknown-widget';
    },
    handler(_req, res) {
      res.status(429).json({
        ok: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'No pudimos registrar la solicitud.'
        }
      });
    }
  });

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '256kb' }));
  app.use(pinoHttp({
    level: env.LOG_LEVEL,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.x-internal-service-key',
        'req.headers.x-widget-key',
        'req.body'
      ],
      remove: true
    }
  }));
  app.use(cors({
    origin(origin, callback) {
      if (!origin || env.CORS_ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
      return callback(new Error('Origin is not allowed by CORS'));
    },
    allowedHeaders: [
      'content-type',
      'authorization',
      'x-internal-service-key',
      'x-widget-key',
      'x-client-origin',
      'x-request-id',
      'mcp-protocol-version'
    ],
    methods: ['POST', 'GET', 'OPTIONS']
  }));

  app.use(rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false
  }));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'business-assistant-mcp',
      version: '0.1.0',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString()
    });
  });

  app.all('/mcp', (req, res) => {
    void handleMcpRequest(req, res);
  });

  app.post('/leads', leadRateLimit, (req, res) => {
    void handleLeadRequest(req, res);
  });

  return app;
}
