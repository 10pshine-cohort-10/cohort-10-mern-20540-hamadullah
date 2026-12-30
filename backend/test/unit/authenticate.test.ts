import { expect } from 'chai';
import sinon from 'sinon';
import { authenticate } from '../../src/middlewares/authenticate';
import { authService, toPublicUser } from '../../src/services/auth.service';
import { tokenService } from '../../src/services/token.service';
import { AppError } from '../../src/utils/app-error';
import { AUTH_COOKIE_NAME } from '../../src/utils/auth-cookie';
import { createNext, createRequest, createResponse } from '../helpers/http';
import { buildUser } from '../helpers/users';

describe('authenticate middleware', () => {
  afterEach(() => {
    sinon.restore();
  });

  it('stores the logged-in user on req.user and calls next()', async () => {
    const publicUser = toPublicUser(buildUser());
    const getUserById = sinon.stub(authService, 'getUserById').resolves(publicUser);
    const req = createRequest({ cookies: { [AUTH_COOKIE_NAME]: tokenService.sign(7) } });
    const next = createNext();

    await authenticate(req, createResponse().res, next);

    expect(getUserById.calledOnceWithExactly(7)).to.equal(true);
    expect(req.user).to.deep.equal(publicUser);
    expect(next.calledOnceWithExactly()).to.equal(true);
  });

  it('rejects a request without the cookie', async () => {
    const next = createNext();

    await authenticate(createRequest({ cookies: {} }), createResponse().res, next);

    const error = next.firstCall.args[0] as AppError;
    expect(error.statusCode).to.equal(401);
    expect(error.code).to.equal('UNAUTHENTICATED');
  });

  it('rejects an empty cookie value', async () => {
    const next = createNext();

    await authenticate(
      createRequest({ cookies: { [AUTH_COOKIE_NAME]: '' } }),
      createResponse().res,
      next,
    );

    expect((next.firstCall.args[0] as AppError).code).to.equal('UNAUTHENTICATED');
  });

  it('passes token errors on without loading the user', async () => {
    const getUserById = sinon.stub(authService, 'getUserById');
    const next = createNext();

    await authenticate(
      createRequest({ cookies: { [AUTH_COOKIE_NAME]: 'garbage' } }),
      createResponse().res,
      next,
    );

    expect((next.firstCall.args[0] as AppError).code).to.equal('INVALID_TOKEN');
    expect(getUserById.called).to.equal(false);
  });

  it('rejects a valid token for a deleted account', async () => {
    sinon
      .stub(authService, 'getUserById')
      .rejects(new AppError(401, 'UNAUTHENTICATED', 'Your account was not found.'));
    const req = createRequest({ cookies: { [AUTH_COOKIE_NAME]: tokenService.sign(99) } });
    const next = createNext();

    await authenticate(req, createResponse().res, next);

    expect((next.firstCall.args[0] as AppError).code).to.equal('UNAUTHENTICATED');
    expect(req.user).to.equal(undefined);
  });
});
