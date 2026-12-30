import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { RateLimitConfig } from '../config/env-schema';
import { AppError } from '../utils/app-error';

/**
 * Limits login and signup attempts per IP address to slow down password guessing.
 * Each call creates a fresh in-memory counter.
 */
export function createAuthRateLimiter(options: RateLimitConfig): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, _res, next) => {
      req.log.warn({ event: 'auth.rate_limited' }, 'Too many authentication attempts');
      next(
        new AppError(
          429,
          'TOO_MANY_REQUESTS',
          'Too many attempts. Please wait a few minutes and try again.',
        ),
      );
    },
  });
}
