import type { NextFunction, Request, Response } from 'express';
import { UniqueConstraintError } from 'sequelize';
import { ZodError } from 'zod';
import { AppError } from '../utils/app-error';

/**
 * A client error from Express's body parser. Most carry a `type`, such as
 * "entity.parse.failed". Some, such as a corrupt gzip body, carry only `status` and
 * `expose: true`, the mark the http-errors library puts on errors that are safe to report.
 */
interface ClientHttpError {
  status: number;
  type?: unknown;
  expose?: unknown;
}

function isClientHttpError(error: unknown): error is ClientHttpError {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { status, type, expose } = error as Partial<ClientHttpError>;
  return (
    typeof status === 'number' &&
    status >= 400 &&
    status < 500 &&
    (typeof type === 'string' || expose === true)
  );
}

/** Converts any thrown value into an AppError with a safe, user-facing message. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : 'body',
      message: issue.message,
    }));
    return new AppError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', details);
  }

  if (isClientHttpError(error)) {
    if (error.type === 'entity.parse.failed') {
      return new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON.');
    }
    if (error.type === 'entity.too.large') {
      return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
    }
    return new AppError(error.status, 'BAD_REQUEST', 'The request could not be processed.');
  }

  // The router throws this for a URL such as /api/notes/%zz that cannot be decoded.
  // Its message repeats the raw URL, so a generic message is sent instead.
  if (error instanceof URIError && (error as URIError & { status?: unknown }).status === 400) {
    return new AppError(400, 'BAD_REQUEST', 'The request could not be processed.');
  }

  if (error instanceof UniqueConstraintError) {
    return new AppError(409, 'CONFLICT', 'This record already exists.');
  }

  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again later.');
}

/**
 * Global error middleware. Always answers with the same JSON shape and never
 * sends stack traces or internal messages to the client.
 * Express recognises error middleware by its four parameters, so `_next` must stay.
 */
export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const appError = toAppError(error);

  if (appError.statusCode >= 500) {
    req.log.error({ err: error }, 'Unhandled error');
  }

  if (res.headersSent) {
    res.end();
    return;
  }
  res.status(appError.statusCode).json(appError.toResponseBody());
}
