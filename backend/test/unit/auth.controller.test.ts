import { expect } from 'chai';
import sinon from 'sinon';
import { getCurrentUser, login, logout, signup } from '../../src/controllers/auth.controller';
import { authService, toPublicUser } from '../../src/services/auth.service';
import { AppError } from '../../src/utils/app-error';
import { AUTH_COOKIE_NAME } from '../../src/utils/auth-cookie';
import { createNext, createRequest, createResponse, createSilentLogger } from '../helpers/http';
import { buildUser } from '../helpers/users';

describe('auth.controller', () => {
  const publicUser = toPublicUser(buildUser());

  afterEach(() => {
    sinon.restore();
  });

  function setup(body?: unknown) {
    const log = createSilentLogger();
    const info = sinon.spy(log, 'info');
    const warn = sinon.spy(log, 'warn');
    const req = createRequest({ body, log });
    const response = createResponse();
    const cookie = sinon.stub(response.res, 'cookie').returns(response.res);
    const clearCookie = sinon.stub(response.res, 'clearCookie').returns(response.res);
    return { req, ...response, cookie, clearCookie, info, warn, next: createNext() };
  }

  describe('signup', () => {
    it('validates, creates the user, sets the cookie and returns 201', async () => {
      const signupStub = sinon
        .stub(authService, 'signup')
        .resolves({ user: publicUser, token: 'signed.jwt.token' });
      const { req, res, status, json, cookie, info, next } = setup({
        name: ' Ada ',
        email: 'ADA@example.com',
        password: 'secret123',
      });

      await signup(req, res, next);

      expect(signupStub.firstCall.args[0]).to.deep.equal({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'secret123',
      });
      expect(cookie.firstCall.args[0]).to.equal(AUTH_COOKIE_NAME);
      expect(cookie.firstCall.args[1]).to.equal('signed.jwt.token');
      expect(status.calledOnceWithExactly(201)).to.equal(true);
      expect(json.firstCall.args[0]).to.deep.equal({ success: true, data: { user: publicUser } });
      expect(info.firstCall.args[0]).to.deep.equal({ event: 'auth.signup', userId: 7 });
      expect(next.called).to.equal(false);
    });

    it('passes validation errors to next() without calling the service', async () => {
      const signupStub = sinon.stub(authService, 'signup');
      const { req, res, next } = setup({ email: 'bad' });

      await signup(req, res, next);

      expect(signupStub.called).to.equal(false);
      expect(next.calledOnce).to.equal(true);
    });

    it('passes service errors to next()', async () => {
      const failure = new AppError(409, 'EMAIL_TAKEN', 'Taken.');
      sinon.stub(authService, 'signup').rejects(failure);
      const { req, res, cookie, next } = setup({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'secret123',
      });

      await signup(req, res, next);

      expect(next.calledOnceWithExactly(failure)).to.equal(true);
      expect(cookie.called).to.equal(false);
    });
  });

  describe('login', () => {
    const body = { email: 'ada@example.com', password: 'secret123' };

    it('sets the cookie and returns the user', async () => {
      sinon.stub(authService, 'login').resolves({ user: publicUser, token: 'signed.jwt.token' });
      const { req, res, status, json, cookie, info, next } = setup(body);

      await login(req, res, next);

      expect(cookie.firstCall.args[1]).to.equal('signed.jwt.token');
      expect(status.calledOnceWithExactly(200)).to.equal(true);
      expect(json.firstCall.args[0]).to.deep.equal({ success: true, data: { user: publicUser } });
      expect(info.firstCall.args[0]).to.deep.equal({ event: 'auth.login', userId: 7 });
    });

    it('logs a failed login as a warning (without the email) and passes the error on', async () => {
      const failure = new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
      sinon.stub(authService, 'login').rejects(failure);
      const { req, res, warn, next } = setup(body);

      await login(req, res, next);

      expect(warn.firstCall.args[0]).to.deep.equal({ event: 'auth.login_failed' });
      expect(next.calledOnceWithExactly(failure)).to.equal(true);
    });

    it('does not log other errors as failed logins', async () => {
      sinon.stub(authService, 'login').rejects(new Error('db down'));
      const { req, res, warn, next } = setup(body);

      await login(req, res, next);

      expect(warn.called).to.equal(false);
      expect(next.calledOnce).to.equal(true);
    });
  });

  describe('logout', () => {
    it('clears the cookie and confirms', () => {
      const { req, res, status, json, clearCookie, info, next } = setup();

      logout(req, res, next);

      expect(clearCookie.firstCall.args[0]).to.equal(AUTH_COOKIE_NAME);
      expect(clearCookie.firstCall.args[1]).to.not.have.property('maxAge');
      expect(status.calledOnceWithExactly(200)).to.equal(true);
      expect(json.firstCall.args[0]).to.deep.equal({
        success: true,
        data: { message: 'You have been logged out.' },
      });
      expect(info.firstCall.args[0]).to.deep.equal({ event: 'auth.logout' });
    });

    it('passes unexpected errors to next()', () => {
      const { req, res, clearCookie, next } = setup();
      const failure = new Error('boom');
      clearCookie.throws(failure);

      logout(req, res, next);

      expect(next.calledOnceWithExactly(failure)).to.equal(true);
    });
  });

  describe('getCurrentUser', () => {
    it('returns req.user', () => {
      const { res, status, json, next } = setup();

      getCurrentUser(createRequest({ user: publicUser }), res, next);

      expect(status.calledOnceWithExactly(200)).to.equal(true);
      expect(json.firstCall.args[0]).to.deep.equal({ success: true, data: { user: publicUser } });
    });

    it('passes a 401 to next() if authenticate did not run', () => {
      const { res, next } = setup();

      getCurrentUser(createRequest(), res, next);

      expect((next.firstCall.args[0] as AppError).statusCode).to.equal(401);
    });
  });
});
