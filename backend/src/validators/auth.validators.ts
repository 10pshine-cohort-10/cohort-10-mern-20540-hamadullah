import { z } from 'zod';
import type { LoginInput, SignupInput } from '../services/auth.types';

/** bcrypt only uses the first 72 bytes of a password, so longer ones are rejected. */
export const MAX_PASSWORD_BYTES = 72;

const email = z
  .string({ error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required.')
  .max(255, 'Email must be at most 255 characters.')
  .pipe(z.email({ error: 'Enter a valid email address.' }));

const bodyError = { error: 'The request body must be a JSON object.' };

export const signupSchema = z.object(
  {
    name: z
      .string({ error: 'Name is required.' })
      .trim()
      .min(1, 'Name is required.')
      .max(100, 'Name must be at most 100 characters.'),
    email,
    password: z
      .string({ error: 'Password is required.' })
      .min(8, 'Password must be at least 8 characters.')
      .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES,
        `Password must be at most ${MAX_PASSWORD_BYTES} bytes.`,
      )
      // \p{L} and \p{N} match letters and digits in any language, not only English.
      .regex(/\p{L}/u, 'Password must contain at least one letter.')
      .regex(/\p{N}/u, 'Password must contain at least one number.'),
  },
  bodyError,
);

export const loginSchema = z.object(
  {
    email,
    // No strength rules on login: they would only hint at the signup policy.
    password: z
      .string({ error: 'Password is required.' })
      .min(1, 'Password is required.')
      .max(1000, 'Password is too long.'),
  },
  bodyError,
);

// Compile-time check: the schemas produce exactly what the service expects.
export const parseSignup = (body: unknown): SignupInput => signupSchema.parse(body);
export const parseLogin = (body: unknown): LoginInput => loginSchema.parse(body);
