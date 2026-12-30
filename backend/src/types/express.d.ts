import type { PublicUser } from '../services/auth.types';

// Adds `req.user` to Express's Request type. The `authenticate` middleware fills it in.
declare module 'express-serve-static-core' {
  interface Request {
    user?: PublicUser;
  }
}
