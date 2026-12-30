import { sequelize } from '../config/database';
import { config } from '../config/env';
import { createMigrator } from './migrator';

// Command-line entry point: `npm run db:migrate`, `db:migrate:undo`, `db:migrate:status`.
// Accepts Umzug's commands: up, down, executed, pending (add --help for options).
console.log(`Using database "${config.database.name}"`);

createMigrator(sequelize, console)
  .runAsCLI()
  .then((succeeded) => {
    if (!succeeded) {
      process.exitCode = 1;
    }
  })
  .catch((error: unknown) => {
    console.error('Migration failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
