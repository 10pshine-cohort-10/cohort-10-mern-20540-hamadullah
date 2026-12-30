import { expect } from 'chai';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env';
import { tokenService } from '../../src/services/token.service';
import { AppError } from '../../src/utils/app-error';

const validClaims = { issuer: 'notes-api', audience: 'notes-web' } as const;

function expectAuthError(action: () => unknown, code: string): void {
  try {
    action();
    expect.fail('expected an AppError');
  } catch (error) {
    expect(error).to.be.instanceOf(AppError);
    expect((error as AppError).statusCode).to.equal(401);
    expect((error as AppError).code).to.equal(code);
  }
}

describe('token.service', () => {
  it('signs a token that verifies back to the same user id', () => {
    const token = tokenService.sign(42);

    expect(tokenService.verify(token)).to.equal(42);
  });

  it('sets the expiry from the configured lifetime', () => {
    const decoded = jwt.decode(tokenService.sign(1)) as jwt.JwtPayload;

    expect((decoded.exp ?? 0) - (decoded.iat ?? 0)).to.equal(config.auth.tokenTtlSeconds);
    expect(decoded.sub).to.equal('1');
  });

  it('rejects an expired token with TOKEN_EXPIRED', () => {
    const expired = jwt.sign({}, config.auth.jwtSecret, {
      ...validClaims,
      subject: '1',
      expiresIn: -10,
    });

    expectAuthError(() => tokenService.verify(expired), 'TOKEN_EXPIRED');
  });

  it('rejects a token whose payload was changed', () => {
    const [header, , signature] = tokenService.sign(1).split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: '2', iss: 'notes-api', aud: 'notes-web', exp: 9999999999 }),
    ).toString('base64url');

    expectAuthError(
      () => tokenService.verify(`${header}.${forgedPayload}.${signature}`),
      'INVALID_TOKEN',
    );
  });

  it('rejects a token signed with a different secret', () => {
    const token = jwt.sign({}, 'another-secret-that-is-long-enough-123456', {
      ...validClaims,
      subject: '1',
    });

    expectAuthError(() => tokenService.verify(token), 'INVALID_TOKEN');
  });

  it('rejects an unsigned token (alg "none")', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: '1', iss: 'notes-api', aud: 'notes-web' }),
    ).toString('base64url');

    expectAuthError(() => tokenService.verify(`${header}.${payload}.`), 'INVALID_TOKEN');
  });

  it('rejects a token meant for a different audience', () => {
    const token = jwt.sign({}, config.auth.jwtSecret, {
      issuer: 'notes-api',
      audience: 'someone-else',
      subject: '1',
    });

    expectAuthError(() => tokenService.verify(token), 'INVALID_TOKEN');
  });

  it('rejects a token whose subject is not a positive whole number', () => {
    for (const subject of ['abc', '0', '-3', '1.5']) {
      const token = jwt.sign({}, config.auth.jwtSecret, { ...validClaims, subject });
      expectAuthError(() => tokenService.verify(token), 'INVALID_TOKEN');
    }
  });

  it('rejects a token without a subject', () => {
    const token = jwt.sign({}, config.auth.jwtSecret, validClaims);

    expectAuthError(() => tokenService.verify(token), 'INVALID_TOKEN');
  });

  it('rejects text that is not a token at all', () => {
    expectAuthError(() => tokenService.verify('not-a-jwt'), 'INVALID_TOKEN');
  });
});
