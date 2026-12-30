import { sequelize } from '../src/config/database';
import { config } from '../src/config/env';
import { ensureDatabaseExists } from '../src/db/ensure-database';
import { createMigrator } from '../src/db/migrator';
import { assertSafeToReset } from './helpers/database';

/**
 * Mocha global setup: runs once before all tests.
 * Stops immediately unless the configured database is a `_test` database,
 * then creates it if needed and applies all migrations.
 */
export async function mochaGlobalSetup(): Promise<void> {
  assertSafeToReset();
  await ensureDatabaseExists(config.database);
  await createMigrator(sequelize).up();
}

/** Mocha global teardown: closes the connection pool so the process can exit. */
export async function mochaGlobalTeardown(): Promise<void> {
  await sequelize.close();
}
