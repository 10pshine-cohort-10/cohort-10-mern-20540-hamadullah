import axios, { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosResponse } from 'axios';

/** One problem with one field, exactly as the backend sends it. */
export interface ApiErrorDetail {
  field: string;
  message: string;
}

interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details?: ApiErrorDetail[] };
}

/** The shape of every successful backend response. */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export const NETWORK_ERROR_MESSAGE =
  'We could not reach the server. Check your connection and try again.';
export const UNEXPECTED_ERROR_MESSAGE = 'Something went wrong. Please try again.';

/** Every failed request becomes an ApiError, so screens only handle one error type. */
export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];
  /** Seconds to wait before retrying (from the Retry-After header on 429 responses). */
  readonly retryAfterSeconds: number | undefined;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    retryAfterSeconds?: number;
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.details = options.details ?? [];
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) {
    return false;
  }
  const { error } = value;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}

function readRetryAfter(headers: AxiosResponse['headers']): number | undefined {
  // Header names are not case-sensitive. AxiosHeaders.get() ignores case;
  // a plain object (rare) is read by its usual lower-case name.
  const raw: unknown =
    headers instanceof AxiosHeaders ? headers.get('retry-after') : headers['retry-after'];
  const seconds = typeof raw === 'string' ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

/** Converts anything thrown by axios into an ApiError with a user-friendly message. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (error instanceof AxiosError) {
    const { response } = error;
    if (!response) {
      return new ApiError({ status: 0, code: 'NETWORK_ERROR', message: NETWORK_ERROR_MESSAGE });
    }
    if (isApiErrorBody(response.data)) {
      return new ApiError({
        status: response.status,
        code: response.data.error.code,
        message: response.data.error.message,
        details: response.data.error.details,
        retryAfterSeconds: readRetryAfter(response.headers),
      });
    }
    return new ApiError({
      status: response.status,
      code: 'UNEXPECTED_RESPONSE',
      message: UNEXPECTED_ERROR_MESSAGE,
    });
  }
  return new ApiError({ status: 0, code: 'UNKNOWN', message: UNEXPECTED_ERROR_MESSAGE });
}

/**
 * The browser sends the httpOnly login cookie automatically (`withCredentials`).
 * The token is never readable by this code and never stored in localStorage.
 */
export const apiClient = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Login, signup, logout and the session check answer 401 for their own reasons
 * (for example a wrong password), so a 401 from them never means "session expired".
 */
const AUTH_ENDPOINTS = new Set(['/auth/login', '/auth/signup', '/auth/logout', '/auth/me']);

export function isAuthEndpoint(url: string | undefined): boolean {
  return url !== undefined && AUTH_ENDPOINTS.has(url.split('?')[0] ?? '');
}

type SessionExpiredListener = () => void;
let sessionExpiredListener: SessionExpiredListener | null = null;

/** The AuthProvider registers here to hear about expired sessions. Returns an unsubscribe function. */
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListener = listener;
  return () => {
    if (sessionExpiredListener === listener) {
      sessionExpiredListener = null;
    }
  };
}

/**
 * Counts logins, logouts and account changes. Each request remembers the session it was
 * sent in, so a slow request from an earlier session cannot end the current one.
 */
let currentSession = 0;
const sentInSession = new WeakMap<object, number>();

/** Called by the AuthProvider whenever a session starts or ends. Returns the new session number. */
export function beginApiSession(): number {
  currentSession += 1;
  return currentSession;
}

export function currentApiSession(): number {
  return currentSession;
}

apiClient.interceptors.request.use((config) => {
  sentInSession.set(config, currentSession);
  return config;
});

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  const apiError = toApiError(error);
  const config = error instanceof AxiosError ? error.config : undefined;
  if (
    apiError.status === 401 &&
    config !== undefined &&
    !isAuthEndpoint(config.url) &&
    sentInSession.get(config) === currentSession
  ) {
    sessionExpiredListener?.();
  }
  return Promise.reject(apiError);
});
