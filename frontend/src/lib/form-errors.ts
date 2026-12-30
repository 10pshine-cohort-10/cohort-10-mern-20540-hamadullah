import type { ApiError } from '../api/client';
import type { FieldErrors } from './validation';

/** 45 -> "45 seconds", 60 -> "1 minute", 600 -> "10 minutes". */
export function formatWait(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
  }
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

/** The message to show above a form for a failed request. */
export function formErrorMessage(error: ApiError): string {
  if (error.code === 'TOO_MANY_REQUESTS') {
    return error.retryAfterSeconds === undefined
      ? 'Too many attempts. Please wait a few minutes and try again.'
      : `Too many attempts. Please wait ${formatWait(error.retryAfterSeconds)} and try again.`;
  }
  return error.message;
}

/** Picks the server's per-field messages that belong to this form. */
export function serverFieldErrors<Field extends string>(
  error: ApiError,
  fields: readonly Field[],
): FieldErrors<Field> {
  const result: FieldErrors<Field> = {};
  for (const detail of error.details) {
    const field = fields.find((candidate) => candidate === detail.field);
    if (field !== undefined && result[field] === undefined) {
      result[field] = detail.message;
    }
  }
  return result;
}

/** The first field (in form order) that has an error, so it can receive focus. */
export function firstInvalidField<Field extends string>(
  order: readonly Field[],
  errors: FieldErrors<Field>,
): Field | undefined {
  return order.find((field) => errors[field] !== undefined);
}
