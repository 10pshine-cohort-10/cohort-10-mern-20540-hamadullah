import type { NextFunction, Request, Response } from 'express';
import { requireUser } from '../middlewares/authenticate';
import { authService } from '../services/auth.service';
import { AppError } from '../utils/app-error';
import { clearAuthCookie, setAuthCookie } from '../utils/auth-cookie';
import { parseLogin, parseSignup } from '../validators/auth.validators';

/** POST /api/auth/signup: creates an account and logs the new user in. */
export async function signup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = parseSignup(req.body);
    const { user, token } = await authService.signup(input);
    setAuthCookie(res, token);
    req.log.info({ event: 'auth.signup', userId: user.id }, 'User signed up');
    res.status(201).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

/** POST /api/auth/login: checks the email and password and sets the login cookie. */
export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = parseLogin(req.body);
    const { user, token } = await authService.login(input);
    setAuthCookie(res, token);
    req.log.info({ event: 'auth.login', userId: user.id }, 'User logged in');
    res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    if (error instanceof AppError && error.code === 'INVALID_CREDENTIALS') {
      req.log.warn({ event: 'auth.login_failed' }, 'Login failed');
    }
    next(error);
  }
}

/**
 * POST /api/auth/logout: removes the login cookie.
 * Works without a valid session so an expired user can always log out.
 */
export function logout(req: Request, res: Response, next: NextFunction): void {
  try {
    clearAuthCookie(res);
    req.log.info({ event: 'auth.logout' }, 'User logged out');
    res.status(200).json({ success: true, data: { message: 'You have been logged out.' } });
  } catch (error) {
    next(error);
  }
}

/** GET /api/auth/me: returns the logged-in user. */
export function getCurrentUser(req: Request, res: Response, next: NextFunction): void {
  try {
    res.status(200).json({ success: true, data: { user: requireUser(req) } });
  } catch (error) {
    next(error);
  }
}
