import { Writable } from 'node:stream';
import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';
import { createApp } from '../../src/app';
import { sequelize } from '../../src/config/database';
import { config } from '../../src/config/env';
import { createLogger } from '../../src/config/logger';
import { getAuthCookie, validSignup } from '../helpers/auth';
import { resetDatabase } from '../helpers/database';

interface LogLine {
  level: number;
  msg: string;
  event?: string;
  userId?: number;
  req?: { method: string; url: string };
  res?: { statusCode: number };
}

/** A logger that records every JSON line it writes, at the most detailed level. */
function createCapturingLogger() {
  const chunks: string[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  return {
    logger: createLogger({ level: 'trace', pretty: false }, destination),
    raw: () => chunks.join(''),
    lines: () =>
      chunks
        .join('')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as LogLine),
  };
}

describe('logging', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('logs requests and user activity but never passwords, tokens or cookies', async () => {
    const capture = createCapturingLogger();
    const app = createApp({ logger: capture.logger });
    const secretPassword = 'Sup3r-Secret-Passw0rd';
    const wrongPassword = 'Wr0ng-Passw0rd-Typed';

    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ ...validSignup, password: secretPassword })
      .expect(201);
    const signupCookie = getAuthCookie(signup);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: validSignup.email, password: secretPassword })
      .expect(200);
    const loginCookie = getAuthCookie(login);

    await request(app)
      .post('/api/auth/login')
      .send({ email: validSignup.email, password: wrongPassword })
      .expect(401);
    await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(`{"email":"${validSignup.email}","password":"${secretPassword}"`)
      .expect(400);
    await request(app)
      .get('/api/auth/me?token=query-string-secret')
      .set('Cookie', loginCookie)
      .set('Authorization', 'Bearer header-secret-value')
      .expect(200);
    await request(app).post('/api/auth/logout').set('Cookie', loginCookie).expect(200);

    const raw = capture.raw();
    const forbidden = [
      secretPassword,
      wrongPassword,
      signupCookie,
      loginCookie,
      signupCookie.split('=')[1] ?? 'unreachable',
      loginCookie.split('=')[1] ?? 'unreachable',
      'notes_token',
      'query-string-secret',
      'header-secret-value',
      config.auth.jwtSecret,
      '$2b$',
    ];
    for (const value of forbidden) {
      expect(raw, `logs must not contain "${value.slice(0, 12)}..."`).to.not.include(value);
    }

    const lines = capture.lines();
    const events = lines.map((line) => line.event).filter(Boolean);
    expect(events).to.include.members([
      'auth.signup',
      'auth.login',
      'auth.login_failed',
      'auth.logout',
    ]);

    const requestLines = lines.filter((line) => line.req && line.res);
    expect(
      requestLines.map((line) => `${line.req?.method ?? ''} ${line.req?.url ?? ''}`),
    ).to.include('GET /api/auth/me');
    expect(requestLines.map((line) => line.res?.statusCode)).to.include.members([
      201, 200, 401, 400,
    ]);
    // Messages use the full path even for routes inside a sub-router.
    expect(requestLines.map((line) => line.msg)).to.include.members([
      'POST /api/auth/signup 201',
      'POST /api/auth/login 200',
      'POST /api/auth/login 401',
      'GET /api/auth/me 200',
      'POST /api/auth/logout 200',
    ]);
  });

  it('logs note activity by id only, never titles, content or search text', async () => {
    const capture = createCapturingLogger();
    const app = createApp({ logger: capture.logger });
    const cookie = getAuthCookie(
      await request(app).post('/api/auth/signup').send(validSignup).expect(201),
    );
    const secretTitle = 'Title-Kite-7731';
    const secretContent = 'Content-Lantern-4410';
    const secretSearch = 'Search-Pebble-9025';

    const created = await request(app)
      .post('/api/notes')
      .set('Cookie', cookie)
      .send({ title: secretTitle, content: `<p>${secretContent}</p>` })
      .expect(201);
    const noteId = (created.body as { data: { note: { id: number } } }).data.note.id;

    await request(app)
      .get('/api/notes')
      .query({ search: secretSearch, sort: 'title' })
      .set('Cookie', cookie)
      .expect(200);
    await request(app).get(`/api/notes/${noteId}`).set('Cookie', cookie).expect(200);
    await request(app)
      .patch(`/api/notes/${noteId}`)
      .set('Cookie', cookie)
      .send({ title: `${secretTitle}-v2`, content: `<p>${secretContent}-v2</p>` })
      .expect(200);
    // Failing requests must not leak the input either.
    await request(app)
      .post('/api/notes')
      .set('Cookie', cookie)
      .send({ title: `${secretTitle}${'x'.repeat(300)}`, content: secretContent })
      .expect(400);
    await request(app)
      .get('/api/notes')
      .query({ search: `${secretSearch}${'y'.repeat(300)}` })
      .set('Cookie', cookie)
      .expect(400);
    await request(app).delete(`/api/notes/${noteId}`).set('Cookie', cookie).expect(200);

    const raw = capture.raw();
    const secrets = { title: secretTitle, content: secretContent, search: secretSearch };
    for (const [field, secret] of Object.entries(secrets)) {
      expect(raw, `the note ${field} leaked into the logs`).to.not.include(secret);
    }

    const lines = capture.lines();
    expect(
      lines.filter((line) => line.event?.startsWith('note.')).map((line) => line.event),
    ).to.deep.equal(['note.created', 'note.updated', 'note.deleted']);
    expect(lines.map((line) => line.msg)).to.include('GET /api/notes 200');
  });

  it('logs client errors at warning level', async () => {
    const capture = createCapturingLogger();
    const app = createApp({ logger: capture.logger });

    await request(app).get('/api/nope').expect(404);

    const line = capture.lines().find((entry) => entry.res?.statusCode === 404);
    expect(line?.level).to.equal(40);
  });

  it('logs server errors at error level', async () => {
    const capture = createCapturingLogger();
    const app = createApp({ logger: capture.logger });
    const authenticate = sinon.stub(sequelize, 'authenticate').rejects(new Error('db down'));

    try {
      await request(app).get('/api/health').expect(503);
    } finally {
      authenticate.restore();
    }

    const line = capture.lines().find((entry) => entry.res?.statusCode === 503);
    expect(line?.level).to.equal(50);
  });
});
