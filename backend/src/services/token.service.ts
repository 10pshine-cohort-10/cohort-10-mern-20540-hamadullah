import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { AppError } from '../utils/app-error';

const ISSUER = 'notes-api';
const AUDIENCE = 'notes-web';
const ALGORITHM = 'HS256';

function invalidToken(): AppError {
  return new AppError(401, 'INVALID_TOKEN', 'Your session is invalid. Please log in again.');
}

export const tokenService = {
  /** Creates a signed JWT whose subject is the user's id. */
  sign: (userId: number): string =>
    jwt.sign({}, config.auth.jwtSecret, {
      algorithm: ALGORITHM,
      subject: String(userId),
      expiresIn: config.auth.tokenTtlSeconds,
      issuer: ISSUER,
      audience: AUDIENCE,
    }),

  /**
   * Checks the signature, algorithm, issuer, audience and expiry,
   * then returns the user id stored in the token.
   */
  verify: (token: string): number => {
    let payload: string | jwt.JwtPayload;
    try {
      payload = jwt.verify(token, config.auth.jwtSecret, {
        algorithms: [ALGORITHM],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new AppError(401, 'TOKEN_EXPIRED', 'Your session has expired. Please log in again.');
      }
      throw invalidToken();
    }

    const userId = typeof payload === 'string' ? Number.NaN : Number(payload.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw invalidToken();
    }
    return userId;
  },
};
