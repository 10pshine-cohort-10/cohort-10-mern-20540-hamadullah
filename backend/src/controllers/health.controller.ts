import type { NextFunction, Request, Response } from 'express';
import { healthService } from '../services/health.service';

/** GET /api/health: reports whether the API and its database are reachable. */
export async function getHealth(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const databaseUp = await healthService.isDatabaseUp();
    if (databaseUp) {
      res.status(200).json({ success: true, data: { status: 'ok', database: 'up' } });
      return;
    }
    res.status(503).json({
      success: false,
      error: { code: 'SERVICE_UNAVAILABLE', message: 'The database is not reachable.' },
    });
  } catch (error) {
    next(error);
  }
}
