import { Router } from 'express';
import type { RateLimitConfig } from '../config/env-schema';
import { getCurrentUser, login, logout, signup } from '../controllers/auth.controller';
import { authenticate } from '../middlewares/authenticate';
import { createAuthRateLimiter } from '../middlewares/rate-limit';

export function createAuthRouter(rateLimit: RateLimitConfig): Router {
  const router = Router();
  // One shared counter for signup and login, so both count towards the same limit.
  const limiter = createAuthRateLimiter(rateLimit);

  router.post('/signup', limiter, signup);
  router.post('/login', limiter, login);
  router.post('/logout', logout);
  router.get('/me', authenticate, getCurrentUser);

  return router;
}
