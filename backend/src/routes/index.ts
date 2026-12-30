import { Router } from 'express';
import { healthRouter } from './health.routes';

/** All API routes, mounted under /api in app.ts. */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
