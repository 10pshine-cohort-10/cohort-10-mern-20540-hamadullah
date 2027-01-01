import { User } from '../../src/models';

/** Builds an unsaved User model instance, for unit tests that stub the repository. */
export function buildUser(fields: Partial<User> = {}): User {
  return User.build({
    id: 7,
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    passwordHash: '$2b$04$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    ...fields,
  });
}
