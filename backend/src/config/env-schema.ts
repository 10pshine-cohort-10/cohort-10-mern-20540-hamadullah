import { isIP } from 'node:net';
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

/** The longest window Node.js can schedule: 2147483647 ms, in whole minutes. */
const MAX_TIMER_MINUTES = Math.floor(2_147_483_647 / 60_000);

const loopbackHosts = new Set(['localhost', '127.0.0.1', '::1']);

/** True when the database runs on this machine, so traffic never crosses a network. */
export function isLoopbackHost(host: string): boolean {
  return loopbackHosts.has(host.toLowerCase());
}

const databaseName = z.string().regex(/^\w+$/, 'may contain only letters, numbers and underscores');

const logLevels = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof logLevels)[number];

/** True when the URL is only an origin: no path (other than "/"), query, fragment or login. */
function isOriginOnly(url: URL): boolean {
  return url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
}

/**
 * One browser origin. Browsers send `Origin: http://localhost:5173` with no trailing slash and
 * CORS compares exactly, so "http://localhost:5173/" is stored as "http://localhost:5173".
 * Checked in one step so a value that is not a URL gives a clear message instead of a crash.
 */
const origin = z
  .string()
  .superRefine((value, context) => {
    const url = URL.canParse(value) ? new URL(value) : null;
    if (url === null || (url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
      context.addIssue({ code: 'custom', message: 'must be a list of http(s) origins' });
    } else if (!isOriginOnly(url)) {
      context.addIssue({
        code: 'custom',
        message: 'must contain origins only, such as http://localhost:5173 (no path)',
      });
    }
  })
  // Runs only when the checks above passed.
  .transform((value) => new URL(value).origin);

/** Comma-separated list of allowed browser origins, e.g. "http://localhost:5173". */
const originList = z
  .string()
  .default('http://localhost:5173')
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  )
  .pipe(z.array(origin).min(1, 'needs at least one origin'));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(logLevels).optional(),
  CORS_ORIGIN: originList,

  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string({ error: 'is required' }).min(1, 'is required'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: databaseName.default('notes_app'),
  DB_NAME_TEST: databaseName.default('notes_app_test'),
  DB_TLS: z.enum(['true', 'false'], { error: 'must be "true" or "false"' }).optional(),
  DB_TLS_CA_FILE: z.string().optional(),

  JWT_SECRET: z
    .string({ error: 'is required' })
    .min(32, 'must be at least 32 characters (use a long random value)'),
  JWT_EXPIRES_IN_MINUTES: z.coerce
    .number()
    .int()
    .min(5)
    .max(60 * 24 * 30)
    .default(60 * 24),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).optional(),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  // Node cannot run a timer later than 2^31 - 1 ms (about 24.8 days); express-rate-limit's
  // cleanup timer would then fire at once and keep resetting the counts.
  LOGIN_RATE_LIMIT_WINDOW_MINUTES: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_TIMER_MINUTES)
    .default(15),
});

export type NodeEnv = 'development' | 'test' | 'production';

/** How the connection to MySQL is encrypted. */
export interface DatabaseTlsConfig {
  /** Encrypt the connection and verify the server's certificate. */
  enabled: boolean;
  /**
   * PEM file with the certificate authority that signed the server's certificate,
   * or null to trust the certificate authorities built into Node.js.
   */
  caFile: string | null;
}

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
  tls: DatabaseTlsConfig;
}

export interface AuthConfig {
  jwtSecret: string;
  /** How long a login lasts, in seconds. Used for both the JWT and the cookie. */
  tokenTtlSeconds: number;
  bcryptSaltRounds: number;
}

export interface RateLimitConfig {
  /** Maximum attempts per IP address inside one window. */
  limit: number;
  windowMs: number;
}

export interface AppConfig {
  nodeEnv: NodeEnv;
  isProduction: boolean;
  isTest: boolean;
  port: number;
  logLevel: LogLevel;
  corsOrigins: string[];
  database: DatabaseConfig;
  auth: AuthConfig;
  loginRateLimit: RateLimitConfig;
}

/** Quiet logs in tests, detailed logs in development, normal logs in production. */
const defaultLogLevel: Record<NodeEnv, LogLevel> = {
  development: 'debug',
  test: 'silent',
  production: 'info',
};

/**
 * TLS is on by default for a remote database and off for one on this machine.
 * A remote database can never be used without TLS. With TLS on, DB_HOST must be a host name:
 * mysql2 only checks that the certificate belongs to the host when it has a name, so with an
 * IP address any certificate signed by a trusted authority would be accepted.
 */
function resolveDatabaseTls(
  host: string,
  tls: 'true' | 'false' | undefined,
  caFile: string | undefined,
): DatabaseTlsConfig {
  const isLocal = isLoopbackHost(host);
  const enabled = tls === undefined ? !isLocal : tls === 'true';
  if (!enabled && !isLocal) {
    throw new Error(
      `DB_TLS cannot be "false" for a remote database (DB_HOST=${host}). Remote connections must be encrypted.`,
    );
  }
  if (!enabled && caFile !== undefined) {
    throw new Error('DB_TLS_CA_FILE is set but DB_TLS is "false".');
  }
  if (enabled && isIP(host) !== 0) {
    throw new Error(
      `DB_HOST=${host} is an IP address. With TLS on, use the server's host name (as written in its certificate) so the certificate can be checked.`,
    );
  }
  return { enabled, caFile: caFile ?? null };
}

/** Treats `NAME=` (an empty value) the same as a variable that is not set. */
function dropEmptyValues(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
}

/** Turns raw environment variables into a validated, typed config object. */
export function parseEnv(source: NodeJS.ProcessEnv): AppConfig {
  const result = envSchema.safeParse(dropEmptyValues(source));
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
    // MySQL on Windows and macOS ignores letter case in database names.
    if (values.DB_NAME_TEST.toLowerCase() === values.DB_NAME.toLowerCase()) {
      throw new Error('DB_NAME_TEST must be different from DB_NAME.');
    }
  }

  return {
    nodeEnv: values.NODE_ENV,
    isProduction: values.NODE_ENV === 'production',
    isTest,
    port: values.PORT,
    logLevel: values.LOG_LEVEL ?? defaultLogLevel[values.NODE_ENV],
    corsOrigins: values.CORS_ORIGIN,
    database: {
      host: values.DB_HOST,
      port: values.DB_PORT,
      user: values.DB_USER,
      password: values.DB_PASSWORD,
      name: isTest ? values.DB_NAME_TEST : values.DB_NAME,
      allowPublicKeyRetrieval: isLoopbackHost(values.DB_HOST),
      tls: resolveDatabaseTls(values.DB_HOST, values.DB_TLS, values.DB_TLS_CA_FILE),
    },
    auth: {
      jwtSecret: values.JWT_SECRET,
      tokenTtlSeconds: values.JWT_EXPIRES_IN_MINUTES * 60,
      // bcrypt is slow on purpose. Tests use the minimum cost so they run fast.
      bcryptSaltRounds: values.BCRYPT_SALT_ROUNDS ?? (isTest ? 4 : 12),
    },
    loginRateLimit: {
      limit: values.LOGIN_RATE_LIMIT_MAX,
      windowMs: values.LOGIN_RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
    },
  };
}
