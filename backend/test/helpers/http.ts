import express from 'express';
import type { Request, Response } from 'express';
import pino from 'pino';
import type { Logger } from 'pino';
import sinon from 'sinon';

/** Builds a fake Express request with only the fields a test needs. */
export function createRequest(fields: Partial<Request> = {}): Request {
  const req = Object.create(express.request) as Request;
  return Object.assign(req, fields);
}

export interface FakeResponse {
  res: Response;
  status: sinon.SinonStub;
  json: sinon.SinonStub;
}

/** Builds a fake Express response whose status() and json() calls can be inspected. */
export function createResponse(): FakeResponse {
  const res = Object.create(express.response) as Response;
  const status = sinon.stub().returns(res);
  const json = sinon.stub().returns(res);
  Object.assign(res, { status, json });
  return { res, status, json };
}

/** A fake `next` function. Its signature fits every form of Express's NextFunction. */
export function createNext(): sinon.SinonStub<[error?: unknown], undefined> {
  return sinon.stub<[error?: unknown], undefined>();
}

/** A real but silent Pino logger. Wrap its methods with sinon.spy to check what was logged. */
export function createSilentLogger(): Logger {
  return pino({ level: 'silent' });
}
