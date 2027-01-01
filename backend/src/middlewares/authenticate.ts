import type { NextFunction, Request, Response } from 'express';
import { authService } from '../services/auth.service';
import type { PublicUser } from '../services/auth.types';
import { tokenService } from '../services/token.service';
import { AppError } from '../utils/app-error';
import { readAuthCookie } from '../utils/auth-cookie';

/**
 * Protects a route: reads the token cookie, verifies it, loads the user
 * and stores them on `req.user`. Answers 401 if any step fails.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = readAuthCookie(req);
    if (!token) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Please log in to continue.');
    }
    const userId = tokenService.verify(token);
    req.user = await authService.getUserById(userId);
    next();
  } catch (error) {
    next(error);
  }
}

/** Returns the logged-in user. Use only in routes protected by `authenticate`. */
export function requireUser(req: Request): PublicUser {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Please log in to continue.');
  }
  return req.user;
}
