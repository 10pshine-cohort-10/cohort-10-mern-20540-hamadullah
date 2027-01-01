import { expect } from 'chai';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app';
import { config } from '../../src/config/env';
import { User } from '../../src/models';
import { tokenService } from '../../src/services/token.service';
import { AUTH_COOKIE_NAME } from '../../src/utils/auth-cookie';
import { getAuthCookie, getAuthSetCookie, signupAndGetCookie, validSignup } from '../helpers/auth';
import { bodyOf, errorOf, userOf } from '../helpers/api';
import { resetDatabase } from '../helpers/database';

describe('auth API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  describe('POST /api/auth/signup', () => {
    it('ignores unknown fields such as isAdmin', async () => {
      const response = await request(createApp())
        .post('/api/auth/signup')
        .send({ ...validSignup, isAdmin: true, id: 999 });

      expect(response.status).to.equal(201);
      expect(userOf(response)).to.not.have.property('isAdmin');
      expect(userOf(response).id).to.not.equal(999);
      const stored = await User.findOne({ where: { email: validSignup.email }, raw: true });
      expect(stored).to.not.have.property('isAdmin');
      expect(stored).to.not.have.property('is_admin');
    });

    it('creates the account, logs the user in and never returns the password hash', async () => {
      const response = await request(createApp())
        .post('/api/auth/signup')
        .send({ ...validSignup, email: '  ADA@Example.com ' });

      expect(response.status).to.equal(201);
      expect(bodyOf(response).success).to.equal(true);
      expect(userOf(response)).to.include({ name: 'Ada Lovelace', email: 'ada@example.com' });
      expect(userOf(response)).to.have.keys(['id', 'name', 'email', 'createdAt', 'updatedAt']);
      expect(JSON.stringify(response.body)).to.not.include('password');

      const saved = await User.findOne({ where: { email: 'ada@example.com' } });
      expect(saved?.passwordHash).to.match(/^\$2b\$/);
      expect(saved?.passwordHash).to.not.equal(validSignup.password);
    });

    it('sets an httpOnly, SameSite=Strict cookie that expires with the token', async () => {
      const response = await request(createApp()).post('/api/auth/signup').send(validSignup);
      const cookie = getAuthSetCookie(response) ?? '';

      expect(cookie).to.match(new RegExp(`^${AUTH_COOKIE_NAME}=[\\w-]+\\.[\\w-]+\\.[\\w-]+;`));
      expect(cookie).to.include('HttpOnly');
      expect(cookie).to.include('SameSite=Strict');
      expect(cookie).to.include('Path=/');
      expect(cookie).to.include(`Max-Age=${config.auth.tokenTtlSeconds}`);
      expect(cookie).to.include('Expires=');
      // Not "Secure" in tests because they use plain HTTP; production sets it (see unit test).
      expect(cookie).to.not.include('Secure');
    });

    it('rejects a duplicate email with 409, even with different letter case', async () => {
      const app = createApp();
      await signupAndGetCookie(app);

      const response = await request(app)
        .post('/api/auth/signup')
        .send({ ...validSignup, email: 'Ada@Example.COM' });

      expect(response.status).to.equal(409);
      expect(response.body).to.deep.equal({
        success: false,
        error: {
          code: 'EMAIL_TAKEN',
          message: 'An account with this email already exists.',
          details: [{ field: 'email', message: 'An account with this email already exists.' }],
        },
      });
      expect(await User.count()).to.equal(1);
    });

    it('rejects invalid input with 400 and a message per field', async () => {
      const response = await request(createApp())
        .post('/api/auth/signup')
        .send({ name: '', email: 'nope', password: 'short' });

      expect(response.status).to.equal(400);
      expect(bodyOf(response).success).to.equal(false);
      expect(errorOf(response).code).to.equal('VALIDATION_ERROR');
      const fields = (errorOf(response).details ?? []).map((detail) => detail.field);
      expect(fields).to.include.members(['name', 'email', 'password']);
      expect(await User.count()).to.equal(0);
    });

    it('rejects a missing body', async () => {
      const response = await request(createApp()).post('/api/auth/signup');

      expect(response.status).to.equal(400);
      expect(errorOf(response).details).to.deep.equal([
        { field: 'body', message: 'The request body must be a JSON object.' },
      ]);
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in with the right password and sets the cookie', async () => {
      const app = createApp();
      await signupAndGetCookie(app);

      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'ADA@example.com', password: validSignup.password });

      expect(response.status).to.equal(200);
      expect(userOf(response).email).to.equal('ada@example.com');
      expect(getAuthSetCookie(response)).to.include('HttpOnly');
    });

    it('gives the same 401 answer for a wrong password and an unknown email', async () => {
      const app = createApp();
      await signupAndGetCookie(app);

      const wrongPassword = await request(app)
        .post('/api/auth/login')
        .send({ email: validSignup.email, password: 'wrong-password1' });
      const unknownEmail = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'wrong-password1' });

      expect(wrongPassword.status).to.equal(401);
      expect(unknownEmail.status).to.equal(401);
      expect(wrongPassword.body).to.deep.equal({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' },
      });
      expect(unknownEmail.body).to.deep.equal(wrongPassword.body);
      expect(getAuthSetCookie(wrongPassword)).to.equal(undefined);
    });

    it('rejects invalid input with 400', async () => {
      const response = await request(createApp())
        .post('/api/auth/login')
        .send({ email: 'not-an-email' });

      expect(response.status).to.equal(400);
      expect(errorOf(response).code).to.equal('VALIDATION_ERROR');
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the logged-in user', async () => {
      const app = createApp();
      const cookie = await signupAndGetCookie(app);

      const response = await request(app).get('/api/auth/me').set('Cookie', cookie);

      expect(response.status).to.equal(200);
      expect(userOf(response)).to.include({ name: 'Ada Lovelace', email: 'ada@example.com' });
    });

    it('rejects a request without a token', async () => {
      const response = await request(createApp()).get('/api/auth/me');

      expect(response.status).to.equal(401);
      expect(response.body).to.deep.equal({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'Please log in to continue.' },
      });
    });

    it('rejects an expired token', async () => {
      const app = createApp();
      await signupAndGetCookie(app);
      const user = await User.findOne({ where: { email: validSignup.email } });
      const expired = jwt.sign({}, config.auth.jwtSecret, {
        algorithm: 'HS256',
        subject: String(user?.id),
        issuer: 'notes-api',
        audience: 'notes-web',
        expiresIn: -60,
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `${AUTH_COOKIE_NAME}=${expired}`);

      expect(response.status).to.equal(401);
      expect(errorOf(response)).to.deep.equal({
        code: 'TOKEN_EXPIRED',
        message: 'Your session has expired. Please log in again.',
      });
    });

    it('rejects a tampered token that tries to become another user', async () => {
      const app = createApp();
      const adaCookie = await signupAndGetCookie(app);
      await signupAndGetCookie(app, { email: 'grace@example.com', name: 'Grace' });
      const grace = await User.findOne({ where: { email: 'grace@example.com' } });

      const [header, , signature] = adaCookie.slice(AUTH_COOKIE_NAME.length + 1).split('.');
      const decoded = jwt.decode(adaCookie.slice(AUTH_COOKIE_NAME.length + 1)) as jwt.JwtPayload;
      const forgedPayload = Buffer.from(
        JSON.stringify({ ...decoded, sub: String(grace?.id) }),
      ).toString('base64url');

      const response = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `${AUTH_COOKIE_NAME}=${header}.${forgedPayload}.${signature}`);

      expect(response.status).to.equal(401);
      expect(errorOf(response).code).to.equal('INVALID_TOKEN');
    });

    it('rejects a valid token for an account that was deleted', async () => {
      const app = createApp();
      const cookie = await signupAndGetCookie(app);
      await User.destroy({ where: { email: validSignup.email } });

      const response = await request(app).get('/api/auth/me').set('Cookie', cookie);

      expect(response.status).to.equal(401);
      expect(errorOf(response).code).to.equal('UNAUTHENTICATED');
    });

    it('ignores a token sent in the Authorization header (cookie only)', async () => {
      const response = await request(createApp())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tokenService.sign(1)}`);

      expect(response.status).to.equal(401);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('clears the cookie so the browser stops sending it', async () => {
      const app = createApp();
      const cookie = await signupAndGetCookie(app);

      const response = await request(app).post('/api/auth/logout').set('Cookie', cookie);

      expect(response.status).to.equal(200);
      expect(response.body).to.deep.equal({
        success: true,
        data: { message: 'You have been logged out.' },
      });
      const cleared = getAuthSetCookie(response) ?? '';
      expect(cleared).to.match(new RegExp(`^${AUTH_COOKIE_NAME}=;`));
      expect(cleared).to.include('Expires=Thu, 01 Jan 1970');
      expect(cleared).to.include('HttpOnly');
      expect(cleared).to.include('SameSite=Strict');

      // The browser now has no cookie, so the next request is not logged in.
      const after = await request(app).get('/api/auth/me');
      expect(after.status).to.equal(401);
    });

    it('works even without a session', async () => {
      const response = await request(createApp()).post('/api/auth/logout');

      expect(response.status).to.equal(200);
    });
  });

  describe('rate limiting', () => {
    const tightLimit = { limit: 3, windowMs: 60_000 };

    it('blocks the 4th login attempt with 429, even with the right password', async () => {
      // A separate app creates the account, so the limited app below has used no attempts yet.
      const right = { email: 'ada@example.com', password: validSignup.password };
      await request(createApp())
        .post('/api/auth/signup')
        .send({ ...validSignup, ...right })
        .expect(201);
      await request(createApp()).post('/api/auth/login').send(right).expect(200);

      const app = createApp({ loginRateLimit: tightLimit });
      const wrong = { email: 'ada@example.com', password: 'wrong-password1' };

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        const response = await request(app).post('/api/auth/login').send(wrong);
        expect(response.status, `attempt ${attempt}`).to.equal(401);
      }

      const blocked = await request(app).post('/api/auth/login').send(right);

      expect(blocked.status).to.equal(429);
      expect(blocked.body).to.deep.equal({
        success: false,
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Too many attempts. Please wait a few minutes and try again.',
        },
      });
      expect(blocked.headers).to.have.property('ratelimit-policy');
      expect(blocked.headers).to.have.property('retry-after');
    });

    it('counts signup and login attempts together', async () => {
      const app = createApp({ loginRateLimit: tightLimit });

      await request(app).post('/api/auth/signup').send({}).expect(400);
      await request(app).post('/api/auth/signup').send({}).expect(400);
      await request(app).post('/api/auth/login').send({}).expect(400);

      await request(app).post('/api/auth/signup').send(validSignup).expect(429);
    });

    it('does not limit other routes', async () => {
      const app = createApp({ loginRateLimit: { limit: 1, windowMs: 60_000 } });
      await request(app).post('/api/auth/login').send({});

      for (let attempt = 0; attempt < 3; attempt += 1) {
        await request(app).get('/api/auth/me').expect(401);
      }
    });
  });

  it('logs in through the cookie returned by login', async () => {
    const app = createApp();
    await signupAndGetCookie(app);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: validSignup.email, password: validSignup.password });

    await request(app).get('/api/auth/me').set('Cookie', getAuthCookie(login)).expect(200);
  });
});
