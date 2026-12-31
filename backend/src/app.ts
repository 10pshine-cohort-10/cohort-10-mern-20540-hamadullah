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
  // API answers hold private notes and account details: browsers and proxies must not keep a
  // copy that someone else could see later, for example with the Back button after logout.
  // Set before CORS and body parsing, so preflight and body-error answers get it too.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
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

/** Stops accepting connections and resolves once the open requests have finished. */
export function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
    // Keep-alive connections with no request in progress would otherwise keep it open.
    server.closeIdleConnections();
  });
}

/**
 * Resolves true if `task` finishes within `timeoutMs`, or false once the time is up.
 * Rejects if `task` fails first.
 */
export function finishesWithin(task: Promise<unknown>, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    // Not unref'd: the deadline must keep the process alive, so a step that hangs without
    // holding anything open still ends in "false" instead of a silent exit.
    const deadline = setTimeout(() => {
      resolve(false);
    }, timeoutMs);
    task.then(
      () => {
        clearTimeout(deadline);
        resolve(true);
      },
      (error: unknown) => {
        clearTimeout(deadline);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
