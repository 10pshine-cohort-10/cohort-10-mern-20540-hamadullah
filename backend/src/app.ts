import express from 'express';
import type { Express } from 'express';
import './models';
import { apiRouter } from './routes';

/** Builds the Express app. Kept separate from server.ts so tests can use it without a port. */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiRouter);

  return app;
}
