import pino from 'pino';
import type { DestinationStream, Logger, LoggerOptions } from 'pino';
import { config } from './env';
import type { LogLevel } from './env-schema';

/**
 * Backup safety net: if any of these fields ever reach a log call, Pino replaces them.
 * The serializers below already avoid logging headers and bodies at all.
 */
export const REDACTED_PATHS = [
  'password',
  'passwordHash',
  'token',
  'content',
  'cookie',
  'authorization',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.content',
  '*.cookie',
  '*.authorization',
  'req.headers',
  'res.headers',
  'req.body',
];

export interface SafeErrorLog {
  type: string;
  message: string;
  stack?: string;
  code?: string;
}

/**
 * Logs only an error's type, message, stack and code.
 * Pino's default would copy every property, e.g. a database error's SQL and parameters,
 * which can contain password hashes or note content.
 */
export function serializeError(error: unknown): SafeErrorLog {
  if (!(error instanceof Error)) {
    return { type: typeof error, message: 'Non-Error value thrown' };
  }
  const code = (error as { code?: unknown }).code;
  return {
    type: error.name,
    message: error.message,
    ...(error.stack ? { stack: error.stack } : {}),
    ...(typeof code === 'string' ? { code } : {}),
  };
}

export interface CreateLoggerOptions {
  level: LogLevel;
  /** Pretty, coloured output for humans (development only). */
  pretty: boolean;
}

/** Builds a Pino logger. Pass `destination` to capture logs (used by tests). */
export function createLogger(
  options: CreateLoggerOptions,
  destination?: DestinationStream,
): Logger {
  const loggerOptions: LoggerOptions = {
    level: options.level,
    base: { service: 'notes-api' },
    redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
    serializers: { err: serializeError },
  };

  if (destination) {
    return pino(loggerOptions, destination);
  }
  if (options.pretty) {
    return pino({
      ...loggerOptions,
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,service' },
      },
    });
  }
  return pino(loggerOptions);
}

/** The app-wide logger. */
export const logger = createLogger({
  level: config.logLevel,
  pretty: config.nodeEnv === 'development',
});
