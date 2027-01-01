import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { HttpLogger } from 'pino-http';

/** "/api/notes?search=secret" -> "/api/notes". Query strings may hold user text. */
export function pathOnly(url: string | undefined): string {
  return (url ?? '').split('?')[0] ?? '';
}

/**
 * The full path of a request. Inside a router Express shortens `req.url`
 * (e.g. "/login" instead of "/api/auth/login") but keeps the original in `originalUrl`.
 */
function requestPath(req: IncomingMessage & { originalUrl?: string }): string {
  return pathOnly(req.originalUrl ?? req.url);
}

interface LoggedRequest {
  id: unknown;
  method: string;
  url: string;
  remoteAddress: string | undefined;
}

/**
 * Logs one line per request with the method, path, status code and response time.
 * Headers (cookies, tokens), query strings and bodies are never logged.
 */
export function createRequestLogger(logger: Logger): HttpLogger {
  return pinoHttp({
    logger,
    genReqId: (_req: IncomingMessage, res: ServerResponse) => {
      const id = randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    wrapSerializers: false,
    serializers: {
      req: (req: IncomingMessage & { id?: unknown; originalUrl?: string }): LoggedRequest => ({
        id: req.id,
        method: req.method ?? 'UNKNOWN',
        url: requestPath(req),
        remoteAddress: req.socket.remoteAddress,
      }),
      res: (res: ServerResponse) => ({ statusCode: res.statusCode }),
    },
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= 500) {
        return 'error';
      }
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
    customSuccessMessage: (req, res) => `${req.method ?? ''} ${requestPath(req)} ${res.statusCode}`,
    customErrorMessage: (req, res) => `${req.method ?? ''} ${requestPath(req)} ${res.statusCode}`,
  });
}
