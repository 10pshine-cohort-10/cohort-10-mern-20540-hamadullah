import { Router } from 'express';
import type { RateLimitConfig } from '../config/env-schema';
import { createAuthRouter } from './auth.routes';
import { healthRouter } from './health.routes';
import { noteRouter } from './note.routes';

export interface ApiRouterOptions {
  loginRateLimit: RateLimitConfig;
}

/** All API routes, mounted under /api in app.ts. */
export function createApiRouter(options: ApiRouterOptions): Router {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/auth', createAuthRouter(options.loginRateLimit));
  router.use('/notes', noteRouter);

  return router;
}
