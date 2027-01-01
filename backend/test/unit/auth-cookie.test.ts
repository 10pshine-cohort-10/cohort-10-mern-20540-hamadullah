import { expect } from 'chai';
import { buildAuthCookieOptions, readAuthCookie } from '../../src/utils/auth-cookie';
import { createRequest } from '../helpers/http';

describe('auth-cookie', () => {
  describe('buildAuthCookieOptions', () => {
    it('is httpOnly, SameSite=Strict and expires with the token', () => {
      expect(buildAuthCookieOptions(false, 3600)).to.deep.equal({
        httpOnly: true,
        secure: false,
        sameSite: 'strict',
        path: '/',
        maxAge: 3_600_000,
      });
    });

    it('is secure (HTTPS only) in production', () => {
      expect(buildAuthCookieOptions(true, 3600).secure).to.equal(true);
    });
  });

  describe('readAuthCookie', () => {
    it('returns the token string', () => {
      expect(readAuthCookie(createRequest({ cookies: { notes_token: 'abc' } }))).to.equal('abc');
    });

    it('returns undefined when cookies are missing or not strings', () => {
      expect(readAuthCookie(createRequest({ cookies: undefined }))).to.equal(undefined);
      expect(readAuthCookie(createRequest({ cookies: { notes_token: { a: 1 } } }))).to.equal(
        undefined,
      );
    });
  });
});
