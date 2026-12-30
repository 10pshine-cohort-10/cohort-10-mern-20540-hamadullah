import { config } from '../config/env';
import { ensureDatabaseExists } from './ensure-database';

// Command-line entry point: `npm run db:create`.
ensureDatabaseExists(config.database)
  .then(() => {
    console.log(`Database "${config.database.name}" is ready.`);
  })
  .catch((error: unknown) => {
    console.error('Could not create the database:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
