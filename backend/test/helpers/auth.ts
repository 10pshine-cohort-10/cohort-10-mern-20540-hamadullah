import type { Express } from 'express';
import request from 'supertest';
import type { Response } from 'supertest';
import { AUTH_COOKIE_NAME } from '../../src/utils/auth-cookie';

export const validSignup = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  password: 'secret123',
};

/** All Set-Cookie headers of a response. */
export function getSetCookies(response: Response): string[] {
  const header: unknown = response.headers['set-cookie'];
  if (Array.isArray(header)) {
    return header.filter((value): value is string => typeof value === 'string');
  }
  return typeof header === 'string' ? [header] : [];
}

/** The full Set-Cookie header for the login cookie, e.g. "notes_token=...; Path=/; HttpOnly". */
export function getAuthSetCookie(response: Response): string | undefined {
  return getSetCookies(response).find((cookie) => cookie.startsWith(`${AUTH_COOKIE_NAME}=`));
}

/** Just "notes_token=<jwt>", ready to send back in a Cookie header. */
export function getAuthCookie(response: Response): string {
  const header = getAuthSetCookie(response);
  if (!header) {
    throw new Error('The response did not set the login cookie.');
  }
  return header.split(';')[0] ?? '';
}

/** Signs up a user and returns the cookie that logs them in. */
export async function signupAndGetCookie(
  app: Express,
  fields: Partial<typeof validSignup> = {},
): Promise<string> {
  const response = await request(app)
    .post('/api/auth/signup')
    .send({ ...validSignup, ...fields })
    .expect(201);
  return getAuthCookie(response);
}
