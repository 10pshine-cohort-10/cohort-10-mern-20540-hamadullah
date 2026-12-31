import { AxiosError } from 'axios';
import { installFakeApi, errorReply } from '../test/fake-api';
import {
  apiClient,
  ApiError,
  isAuthEndpoint,
  NETWORK_ERROR_MESSAGE,
  onSessionExpired,
  toApiError,
  UNEXPECTED_ERROR_MESSAGE,
} from './client';

describe('api client', () => {
  it('sends cookies and uses the /api prefix', () => {
    expect(apiClient.defaults.withCredentials).toBe(true);
    expect(apiClient.defaults.baseURL).toBe('/api');
  });

  describe('toApiError', () => {
    it('reads the backend error format, details and Retry-After', async () => {
      installFakeApi({
        'POST /auth/login': errorReply(
          429,
          'TOO_MANY_REQUESTS',
          'Too many attempts.',
          [{ field: 'email', message: 'x' }],
          { 'Retry-After': '90' },
        ),
      });

      const error = await apiClient.post('/auth/login').catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status: 429,
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many attempts.',
        details: [{ field: 'email', message: 'x' }],
        retryAfterSeconds: 90,
      });
    });

    it('turns a network failure into a friendly NETWORK_ERROR', async () => {
      installFakeApi({ 'GET /notes': 'network-error' });

      const error = await apiClient.get('/notes').catch((caught: unknown) => caught);

      expect(error).toMatchObject({
        status: 0,
        code: 'NETWORK_ERROR',
        message: NETWORK_ERROR_MESSAGE,
      });
    });

    it('handles error responses that are not in the backend format', async () => {
      installFakeApi({ 'GET /notes': { status: 502, body: '<html>Bad gateway</html>' } });

      const error = await apiClient.get('/notes').catch((caught: unknown) => caught);

      expect(error).toMatchObject({
        status: 502,
        code: 'UNEXPECTED_RESPONSE',
        message: UNEXPECTED_ERROR_MESSAGE,
      });
    });

    it('ignores a Retry-After header that is not a number', async () => {
      installFakeApi({
        'GET /notes': errorReply(429, 'TOO_MANY_REQUESTS', 'Slow down.', undefined, {
          'retry-after': 'soon',
        }),
      });

      const error = (await apiClient.get('/notes').catch((caught: unknown) => caught)) as ApiError;

      expect(error.retryAfterSeconds).toBeUndefined();
    });

    it('passes ApiErrors through and wraps anything else', () => {
      const existing = new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Nope.' });

      expect(toApiError(existing)).toBe(existing);
      expect(toApiError(new Error('boom'))).toMatchObject({ code: 'UNKNOWN', status: 0 });
      expect(toApiError(new AxiosError('x'))).toMatchObject({ code: 'NETWORK_ERROR' });
    });
  });

  describe('session expiry', () => {
    it('knows which endpoints are part of logging in', () => {
      expect(isAuthEndpoint('/auth/login')).toBe(true);
      expect(isAuthEndpoint('/auth/me?x=1')).toBe(true);
      expect(isAuthEndpoint('/notes')).toBe(false);
      expect(isAuthEndpoint(undefined)).toBe(false);
    });

    it('reports a 401 from a protected request', async () => {
      installFakeApi({ 'GET /notes': errorReply(401, 'TOKEN_EXPIRED', 'Expired.') });
      const listener = jest.fn();
      const unsubscribe = onSessionExpired(listener);

      await apiClient.get('/notes').catch(() => undefined);

      expect(listener).toHaveBeenCalledTimes(1);
      unsubscribe();
    });

    it('does not report a wrong password (401 from /auth/login) as an expired session', async () => {
      installFakeApi({
        'POST /auth/login': errorReply(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.'),
      });
      const listener = jest.fn();
      const unsubscribe = onSessionExpired(listener);

      await apiClient.post('/auth/login').catch(() => undefined);

      expect(listener).not.toHaveBeenCalled();
      unsubscribe();
    });

    it('does not report other errors', async () => {
      installFakeApi({ 'GET /notes': errorReply(404, 'NOT_FOUND', 'Missing.') });
      const listener = jest.fn();
      const unsubscribe = onSessionExpired(listener);

      await apiClient.get('/notes').catch(() => undefined);

      expect(listener).not.toHaveBeenCalled();
      unsubscribe();
    });

    it('stops reporting after unsubscribing', async () => {
      installFakeApi({ 'GET /notes': errorReply(401, 'UNAUTHENTICATED', 'Log in.') });
      const listener = jest.fn();
      onSessionExpired(listener)();

      await apiClient.get('/notes').catch(() => undefined);

      expect(listener).not.toHaveBeenCalled();
    });
  });
});
