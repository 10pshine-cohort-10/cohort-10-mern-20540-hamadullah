import { expect } from 'chai';
import { UniqueConstraintError } from 'sequelize';
import sinon from 'sinon';
import { z } from 'zod';
import { errorHandler, toAppError } from '../../src/middlewares/error-handler';
import { notFoundHandler } from '../../src/middlewares/not-found';
import { AppError } from '../../src/utils/app-error';
import { createNext, createRequest, createResponse, createSilentLogger } from '../helpers/http';

describe('error handling', () => {
  afterEach(() => {
    sinon.restore();
  });

  describe('toAppError', () => {
    it('returns an AppError unchanged', () => {
      const error = new AppError(404, 'NOT_FOUND', 'Missing.');

      expect(toAppError(error)).to.equal(error);
    });

    it('turns a Zod error into a 400 with one detail per field', () => {
      const result = z.object({ email: z.email(), age: z.number() }).safeParse({ email: 'x' });
      const appError = toAppError(result.error);

      expect(appError.statusCode).to.equal(400);
      expect(appError.code).to.equal('VALIDATION_ERROR');
      expect(appError.details?.map((detail) => detail.field)).to.deep.equal(['email', 'age']);
    });

    it('names the whole body when the body itself is wrong', () => {
      const result = z.object({ email: z.string() }).safeParse(undefined);

      expect(toAppError(result.error).details?.[0]?.field).to.equal('body');
    });

    it('turns malformed JSON into a 400 INVALID_JSON', () => {
      const parseError = Object.assign(new SyntaxError('Unexpected token'), {
        type: 'entity.parse.failed',
        status: 400,
      });

      const appError = toAppError(parseError);
      expect(appError.statusCode).to.equal(400);
      expect(appError.code).to.equal('INVALID_JSON');
    });

    it('turns a too-large body into a 413', () => {
      const appError = toAppError(
        Object.assign(new Error('too large'), { type: 'entity.too.large', status: 413 }),
      );

      expect(appError.statusCode).to.equal(413);
      expect(appError.code).to.equal('PAYLOAD_TOO_LARGE');
    });

    it('keeps other client errors from the body parser as generic 4xx', () => {
      const appError = toAppError(
        Object.assign(new Error('bad charset'), { type: 'charset.unsupported', status: 415 }),
      );

      expect(appError.statusCode).to.equal(415);
      expect(appError.code).to.equal('BAD_REQUEST');
      expect(appError.message).to.equal('The request could not be processed.');
    });

    it('turns a URL the router could not decode into a generic 400', () => {
      const decodeError = Object.assign(new URIError("Failed to decode param '%zz'"), {
        status: 400,
      });
      const appError = toAppError(decodeError);

      expect(appError.statusCode).to.equal(400);
      expect(appError.code).to.equal('BAD_REQUEST');
      expect(appError.message).to.equal('The request could not be processed.');
    });

    it('turns a client error marked safe by http-errors into a generic 4xx', () => {
      const corruptGzip = Object.assign(new Error('incorrect header check'), {
        status: 400,
        expose: true,
        code: 'Z_DATA_ERROR',
      });
      const appError = toAppError(corruptGzip);

      expect(appError.statusCode).to.equal(400);
      expect(appError.code).to.equal('BAD_REQUEST');
      expect(appError.message).to.equal('The request could not be processed.');
    });

    it('does not trust a 4xx status on an error that is not marked safe', () => {
      const internal = Object.assign(new Error('connect ECONNREFUSED'), { status: 400 });

      expect(toAppError(internal).statusCode).to.equal(500);
      expect(
        toAppError(Object.assign(new Error('x'), { status: 503, expose: true })).statusCode,
      ).to.equal(500);
    });

    it('keeps other URI errors as a 500', () => {
      expect(toAppError(new URIError('URI malformed')).statusCode).to.equal(500);
    });

    it('turns a unique constraint error into a 409', () => {
      const appError = toAppError(new UniqueConstraintError({ message: 'dup' }));

      expect(appError.statusCode).to.equal(409);
      expect(appError.code).to.equal('CONFLICT');
    });

    it('hides the message of unknown errors behind a generic 500', () => {
      const appError = toAppError(new Error('connect ECONNREFUSED 10.0.0.1:3306'));

      expect(appError.statusCode).to.equal(500);
      expect(appError.code).to.equal('INTERNAL_ERROR');
      expect(appError.message).to.equal('Something went wrong. Please try again later.');
    });

    it('handles values that are not errors', () => {
      expect(toAppError('a string').statusCode).to.equal(500);
    });
  });

  describe('errorHandler', () => {
    it('sends the error body with the right status', () => {
      const { res, status, json } = createResponse();

      errorHandler(
        new AppError(404, 'NOT_FOUND', 'Missing.'),
        createRequest({ log: createSilentLogger() }),
        res,
        createNext(),
      );

      expect(status.calledOnceWithExactly(404)).to.equal(true);
      expect(json.firstCall.args[0]).to.deep.equal({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Missing.' },
      });
    });

    it('logs server errors but never sends the stack trace', () => {
      const log = createSilentLogger();
      const logError = sinon.spy(log, 'error');
      const { res, json } = createResponse();
      const failure = new Error('database exploded');

      errorHandler(failure, createRequest({ log }), res, createNext());

      expect(logError.calledOnce).to.equal(true);
      const body = JSON.stringify(json.firstCall.args[0]);
      expect(body).to.not.include('database exploded');
      expect(body).to.not.include('at ');
    });

    it('does not log client errors as server errors', () => {
      const log = createSilentLogger();
      const logError = sinon.spy(log, 'error');
      const { res } = createResponse();

      errorHandler(
        new AppError(400, 'BAD_REQUEST', 'No.'),
        createRequest({ log }),
        res,
        createNext(),
      );

      expect(logError.called).to.equal(false);
    });

    it('ends the response instead of writing twice when headers were already sent', () => {
      const { res, status } = createResponse();
      const end = sinon.stub(res, 'end');
      Object.defineProperty(res, 'headersSent', { value: true });

      errorHandler(
        new Error('late'),
        createRequest({ log: createSilentLogger() }),
        res,
        createNext(),
      );

      expect(end.calledOnce).to.equal(true);
      expect(status.called).to.equal(false);
    });
  });

  describe('notFoundHandler', () => {
    it('passes a 404 that names the route', () => {
      const next = createNext();

      notFoundHandler(
        createRequest({ method: 'GET', url: '/api/nope' }),
        createResponse().res,
        next,
      );

      const error = next.firstCall.args[0] as AppError;
      expect(error.statusCode).to.equal(404);
      expect(error.message).to.equal('Route GET /api/nope was not found.');
    });
  });
});
