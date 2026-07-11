import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from '../config/env.js';
import { handleMcpRequest } from './mcp-handler.js';

export function createHttpApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '256kb' }));
  app.use(pinoHttp({ level: env.LOG_LEVEL }));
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

  return app;
}
