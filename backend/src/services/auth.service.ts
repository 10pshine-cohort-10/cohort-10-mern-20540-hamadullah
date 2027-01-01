import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { UniqueConstraintError } from 'sequelize';
import { config } from '../config/env';
import type { User } from '../models';
import { userRepository } from '../repositories/user.repository';
import { AppError } from '../utils/app-error';
import type { AuthResult, LoginInput, PublicUser, SignupInput } from './auth.types';
import { tokenService } from './token.service';

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function emailTaken(): AppError {
  return new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists.', [
    { field: 'email', message: 'An account with this email already exists.' },
  ]);
}

/** One message for "unknown email" and "wrong password", so emails cannot be discovered. */
function invalidCredentials(): AppError {
  return new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
}

let dummyHash: Promise<string> | undefined;

/**
 * A real bcrypt hash of a random value. When the email is unknown we still compare
 * against it, so the response takes about as long as for a real account.
 */
function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash(randomUUID(), config.auth.bcryptSaltRounds);
  return dummyHash;
}

export const authService = {
  signup: async (input: SignupInput): Promise<AuthResult> => {
    if (await userRepository.findByEmail(input.email)) {
      throw emailTaken();
    }

    const passwordHash = await bcrypt.hash(input.password, config.auth.bcryptSaltRounds);
    let user: User;
    try {
      user = await userRepository.create({ name: input.name, email: input.email, passwordHash });
    } catch (error) {
      // Two signups with the same email at the same moment: the unique index decides.
      if (error instanceof UniqueConstraintError) {
        throw emailTaken();
      }
      throw error;
    }

    return { user: toPublicUser(user), token: tokenService.sign(user.id) };
  },

  login: async (input: LoginInput): Promise<AuthResult> => {
    const user = await userRepository.findByEmail(input.email);
    const hashToCheck = user ? user.passwordHash : await getDummyHash();
    const passwordMatches = await bcrypt.compare(input.password, hashToCheck);

    if (!user || !passwordMatches) {
      throw invalidCredentials();
    }
    return { user: toPublicUser(user), token: tokenService.sign(user.id) };
  },

  /** Loads the user a token belongs to. Fails if the account was deleted. */
  getUserById: async (userId: number): Promise<PublicUser> => {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError(
        401,
        'UNAUTHENTICATED',
        'Your account was not found. Please log in again.',
      );
    }
    return toPublicUser(user);
  },
};
