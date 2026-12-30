import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { config } from './config/env';
import type { RateLimitConfig } from './config/env-schema';
import { logger as defaultLogger } from './config/logger';
import { errorHandler } from './middlewares/error-handler';
import { notFoundHandler } from './middlewares/not-found';
import { createRequestLogger } from './middlewares/request-logger';
import './models';
import { createApiRouter } from './routes';

/** Lets tests swap in a capturing logger or a tighter rate limit. */
export interface AppOptions {
  logger?: Logger;
  loginRateLimit?: RateLimitConfig;
}

/** Builds the Express app. Kept separate from server.ts so tests can use it without a port. */
export function createApp(options: AppOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(createRequestLogger(options.logger ?? defaultLogger));
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(
    '/api',
    createApiRouter({ loginRateLimit: options.loginRateLimit ?? config.loginRateLimit }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
