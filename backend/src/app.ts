import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import http from 'node:http';
import type { Server } from 'node:http';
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

  // API answers hold private notes and account details: browsers and proxies must not keep a
  // copy that someone else could see later, for example with the Back button after logout.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(
    '/api',
    createApiRouter({ loginRateLimit: options.loginRateLimit ?? config.loginRateLimit }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

/**
 * Opens the port and resolves once it is really listening. Rejects if it cannot open it,
 * for example with EADDRINUSE when another program already uses the port.
 */
export function listen(app: Express, port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    const onError = (error: Error): void => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = (): void => {
      server.off('error', onError);
      resolve(server);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
}

/**
 * Stops accepting connections and lets open requests finish. Connections still open after
 * `timeoutMs` are cut so shutdown always ends. Resolves true if it had to cut any.
 */
export function closeServer(server: Server, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    let forced = false;
    const deadline = setTimeout(() => {
      forced = true;
      server.closeAllConnections();
    }, timeoutMs);
    server.close((error) => {
      clearTimeout(deadline);
      if (error) {
        reject(error);
      } else {
        resolve(forced);
      }
    });
    // Keep-alive connections with no request in progress would otherwise wait for the deadline.
    server.closeIdleConnections();
  });
}
