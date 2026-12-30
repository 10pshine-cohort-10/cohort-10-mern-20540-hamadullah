import { z } from 'zod';

/** Every test database name must end with this suffix so tests can never wipe real data. */
export const TEST_DATABASE_SUFFIX = '_test';

/**
 * Throws if `name` is not a test database name.
 * Called before tests run and again before any test helper clears tables.
 */
export function assertTestDatabaseName(name: string): string {
  if (!name.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `Refusing to use database "${name}" for tests: the name must end in "${TEST_DATABASE_SUFFIX}".`,
    );
  }
  return name;
}

const databaseName = z.string().regex(/^\w+$/, 'may contain only letters, numbers and underscores');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string({ error: 'is required' }).min(1, 'is required'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: databaseName.default('notes_app'),
  DB_NAME_TEST: databaseName.default('notes_app_test'),
});

const loopbackHosts = new Set(['localhost', '127.0.0.1', '::1']);

/** True when the database runs on this machine, so traffic never crosses a network. */
export function isLoopbackHost(host: string): boolean {
  return loopbackHosts.has(host.toLowerCase());
}

export type NodeEnv = 'development' | 'test' | 'production';

export interface DatabaseConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  /** The database this process connects to (the test database when NODE_ENV is "test"). */
  name: string;
  /**
   * MySQL 8+/9 `caching_sha2_password` login may need the server's RSA public key.
   * Fetching it is only safe when no network sits between us and MySQL,
   * so this is true for localhost only. Remote databases must use TLS instead.
   */
  allowPublicKeyRetrieval: boolean;
}

export interface AppConfig {
  nodeEnv: NodeEnv;
  isProduction: boolean;
  isTest: boolean;
  port: number;
  database: DatabaseConfig;
}

/** Turns raw environment variables into a validated, typed config object. */
export function parseEnv(source: NodeJS.ProcessEnv): AppConfig {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${problems}`);
  }

  const values = result.data;
  const isTest = values.NODE_ENV === 'test';

  if (isTest) {
    assertTestDatabaseName(values.DB_NAME_TEST);
    if (values.DB_NAME_TEST === values.DB_NAME) {
      throw new Error('DB_NAME_TEST must be different from DB_NAME.');
    }
  }

  return {
    nodeEnv: values.NODE_ENV,
    isProduction: values.NODE_ENV === 'production',
    isTest,
    port: values.PORT,
    database: {
      host: values.DB_HOST,
      port: values.DB_PORT,
      user: values.DB_USER,
      password: values.DB_PASSWORD,
      name: isTest ? values.DB_NAME_TEST : values.DB_NAME,
      allowPublicKeyRetrieval: isLoopbackHost(values.DB_HOST),
    },
  };
}
