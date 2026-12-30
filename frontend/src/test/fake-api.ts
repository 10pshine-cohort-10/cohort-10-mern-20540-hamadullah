import { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosAdapter, AxiosResponse } from 'axios';
import { apiClient } from '../api/client';
import type { User } from '../api/auth';
import type { NoteSummary } from '../api/notes';

/** What the fake server answers. */
export interface FakeReply {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface RecordedRequest {
  method: string;
  url: string;
  body: unknown;
  /** Query string values (axios `params`), e.g. { page: '2' }. */
  params: Record<string, string>;
}

type ReplyOrFailure = FakeReply | 'network-error';
export type FakeHandler =
  ReplyOrFailure | ((request: RecordedRequest) => ReplyOrFailure | Promise<ReplyOrFailure>);

/** Routes are keyed like "POST /auth/login". */
export type FakeRoutes = Record<string, FakeHandler>;

export interface FakeApi {
  requests: RecordedRequest[];
  /** Changes what a route answers from now on. */
  respond: (route: string, handler: FakeHandler) => void;
}

/**
 * Replaces the network with an in-memory fake inside axios itself, so the real
 * client, interceptors and error handling all run in tests.
 */
export function installFakeApi(initialRoutes: FakeRoutes = {}): FakeApi {
  const routes: FakeRoutes = { ...initialRoutes };
  const requests: RecordedRequest[] = [];

  const adapter: AxiosAdapter = async (config) => {
    const method = (config.method ?? 'get').toUpperCase();
    const url = config.url ?? '';
    const body: unknown = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    const params = Object.fromEntries(
      Object.entries((config.params ?? {}) as Record<string, unknown>).map(([key, value]) => [
        key,
        String(value),
      ]),
    );
    const request = { method, url, body, params };
    requests.push(request);

    const route = `${method} ${url}`;
    if (!Object.hasOwn(routes, route)) {
      throw new Error(`The fake API has no route for ${route}`);
    }
    const handler = routes[route];
    const reply = typeof handler === 'function' ? await handler(request) : handler;
    if (reply === 'network-error') {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
    }

    const response: AxiosResponse = {
      data: reply.body,
      status: reply.status,
      statusText: '',
      headers: new AxiosHeaders(reply.headers),
      config,
      request: {},
    };
    if (reply.status >= 400) {
      throw new AxiosError(
        `Request failed with status code ${reply.status}`,
        AxiosError.ERR_BAD_REQUEST,
        config,
        {},
        response,
      );
    }
    return response;
  };

  apiClient.defaults.adapter = adapter;
  return {
    requests,
    respond: (route, handler) => {
      routes[route] = handler;
    },
  };
}

export const testUser: User = {
  id: 1,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

export function userReply(user: User = testUser, status = 200): FakeReply {
  return { status, body: { success: true, data: { user } } };
}

export function errorReply(
  status: number,
  code: string,
  message: string,
  details?: { field: string; message: string }[],
  headers?: Record<string, string>,
): FakeReply {
  return {
    status,
    body: { success: false, error: { code, message, ...(details ? { details } : {}) } },
    ...(headers ? { headers } : {}),
  };
}

/** The usual "no cookie" answer from GET /auth/me. */
export const notLoggedIn = errorReply(401, 'UNAUTHENTICATED', 'Please log in to continue.');

/** A promise you can resolve later, for testing loading states. */
export function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** A note card as GET /notes returns it. */
export function noteSummary(id: number, overrides: Partial<NoteSummary> = {}): NoteSummary {
  return {
    id,
    title: `Note ${String(id)}`,
    excerpt: `Text of note ${String(id)}`,
    isPinned: false,
    createdAt: '2026-01-02T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
    ...overrides,
  };
}

/** A GET /notes answer. `totalItems` defaults to the notes given (a single page). */
export function notesPageReply(
  notes: NoteSummary[],
  {
    page = 1,
    limit = 12,
    totalItems = notes.length,
  }: { page?: number; limit?: number; totalItems?: number } = {},
): FakeReply {
  const totalPages = Math.ceil(totalItems / limit);
  return {
    status: 200,
    body: {
      success: true,
      data: {
        notes,
        pagination: {
          page,
          limit,
          totalItems,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
      },
    },
  };
}
