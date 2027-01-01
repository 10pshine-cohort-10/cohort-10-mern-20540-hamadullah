import path from 'node:path';
import { parseEnv } from './env-schema';

/** Loads backend/.env if it exists. Variables already set in the shell win over the file. */
function loadEnvFile(): void {
  try {
    process.loadEnvFile(path.resolve(__dirname, '../../.env'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}

loadEnvFile();

/** Validated app configuration. Importing this fails fast if the environment is invalid. */
export const config = parseEnv(process.env);
