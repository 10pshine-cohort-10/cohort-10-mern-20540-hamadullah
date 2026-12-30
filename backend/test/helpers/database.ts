import { sequelize } from '../../src/config/database';
import { assertTestDatabaseName } from '../../src/config/env-schema';
import { Note, User } from '../../src/models';

/**
 * Throws unless we are in the test environment AND connected to a `_test` database.
 * Every helper that deletes data calls this first.
 */
export function assertSafeToReset(): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Refusing to reset the database: NODE_ENV is not "test".');
  }
  assertTestDatabaseName(sequelize.getDatabaseName());
}

/** Deletes all rows from the test database (notes first, then users). */
export async function resetDatabase(): Promise<void> {
  assertSafeToReset();
  await Note.destroy({ where: {} });
  await User.destroy({ where: {} });
}
