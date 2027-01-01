import type { NextFunction, Request, Response } from 'express';
import { healthService } from '../services/health.service';
import { AppError } from '../utils/app-error';

/** GET /api/health: reports whether the API and its database are reachable. */
export async function getHealth(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!(await healthService.isDatabaseUp())) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'The database is not reachable.');
    }
    res.status(200).json({ success: true, data: { status: 'ok', database: 'up' } });
  } catch (error) {
    next(error);
  }
}
