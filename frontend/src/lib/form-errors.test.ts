import { ApiError } from '../api/client';
import { firstInvalidField, formatWait, formErrorMessage, serverFieldErrors } from './form-errors';

describe('form error helpers', () => {
  it('formats waiting times', () => {
    expect(formatWait(1)).toBe('1 second');
    expect(formatWait(45)).toBe('45 seconds');
    expect(formatWait(60)).toBe('1 minute');
    expect(formatWait(61)).toBe('2 minutes');
    expect(formatWait(900)).toBe('15 minutes');
  });

  it('explains rate limiting with the wait time when the server sends one', () => {
    const limited = (retryAfterSeconds?: number) =>
      new ApiError({
        status: 429,
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many attempts.',
        ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
      });

    expect(formErrorMessage(limited(120))).toBe(
      'Too many attempts. Please wait 2 minutes and try again.',
    );
    expect(formErrorMessage(limited())).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
  });

  it('uses the server message for other errors', () => {
    expect(
      formErrorMessage(
        new ApiError({
          status: 401,
          code: 'INVALID_CREDENTIALS',
          message: 'Incorrect email or password.',
        }),
      ),
    ).toBe('Incorrect email or password.');
  });

  it('keeps only details for fields in the form, first message per field', () => {
    const error = new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Fix it.',
      details: [
        { field: 'email', message: 'Bad email.' },
        { field: 'email', message: 'Second message.' },
        { field: 'body', message: 'Ignored.' },
      ],
    });

    expect(serverFieldErrors(error, ['email', 'password'] as const)).toEqual({
      email: 'Bad email.',
    });
  });

  it('finds the first invalid field in form order', () => {
    expect(firstInvalidField(['name', 'email'] as const, { email: 'x', name: 'y' })).toBe('name');
    expect(firstInvalidField(['name', 'email'] as const, {})).toBeUndefined();
  });
});
