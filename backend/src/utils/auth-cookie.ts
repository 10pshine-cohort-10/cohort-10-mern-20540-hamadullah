import type { CookieOptions, Request, Response } from 'express';
import { config } from '../config/env';

/** Name of the cookie that holds the login token. */
export const AUTH_COOKIE_NAME = 'notes_token';

/**
 * - httpOnly: JavaScript in the browser cannot read the cookie (protects against XSS theft).
 * - sameSite "strict": the browser does not send it on requests from other sites (blocks CSRF).
 * - secure: only sent over HTTPS, switched on in production.
 */
export function buildAuthCookieOptions(
  isProduction: boolean,
  maxAgeSeconds: number,
): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  };
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(
    AUTH_COOKIE_NAME,
    token,
    buildAuthCookieOptions(config.isProduction, config.auth.tokenTtlSeconds),
  );
}

export function clearAuthCookie(res: Response): void {
  const { maxAge: _maxAge, ...options } = buildAuthCookieOptions(
    config.isProduction,
    config.auth.tokenTtlSeconds,
  );
  res.clearCookie(AUTH_COOKIE_NAME, options);
}

/** Returns the token from the request's cookie, or undefined when there is none. */
export function readAuthCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const token = cookies?.[AUTH_COOKIE_NAME];
  return typeof token === 'string' && token.length > 0 ? token : undefined;
}
