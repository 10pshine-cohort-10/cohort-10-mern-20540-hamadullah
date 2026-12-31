import type { NextFunction, Request, Response } from 'express';
import { UniqueConstraintError } from 'sequelize';
import { ZodError } from 'zod';
import { AppError } from '../utils/app-error';

/** Errors created by Express's JSON body parser carry a `type` and an HTTP `status`. */
interface BodyParserError {
  type: string;
  status: number;
}

function isBodyParserError(error: unknown): error is BodyParserError {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as Partial<BodyParserError>).type === 'string' &&
    typeof (error as Partial<BodyParserError>).status === 'number'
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

  if (isBodyParserError(error)) {
    if (error.type === 'entity.parse.failed') {
      return new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON.');
    }
    if (error.type === 'entity.too.large') {
      return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
    }
    if (error.status >= 400 && error.status < 500) {
      return new AppError(error.status, 'BAD_REQUEST', 'The request could not be processed.');
    }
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
