import { expect } from 'chai';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import net from 'node:net';
import request from 'supertest';
import { closeServer, createApp, finishesWithin, listen } from '../../src/app';
import { errorOf } from '../helpers/api';

function portOf(server: net.Server): number {
  return (server.address() as AddressInfo).port;
}

/** Occupies a free port the way another program would. */
function occupyPort(): Promise<net.Server> {
  return new Promise((resolve) => {
    const blocker = net.createServer();
    blocker.listen(0, () => {
      resolve(blocker);
    });
  });
}

describe('listen and closeServer', () => {
  it('resolves only once the port is open and serving', async () => {
    const server = await listen(createApp(), 0);
    try {
      expect(server.listening).to.equal(true);
      const response = await fetch(`http://localhost:${portOf(server)}/api/health`);
      expect(response.status).to.equal(200);
    } finally {
      await closeServer(server);
    }
  });

  it('rejects with EADDRINUSE when the port is already in use', async () => {
    const blocker = await occupyPort();
    try {
      const error: unknown = await listen(createApp(), portOf(blocker)).then(
        () => expect.fail('listen should have failed'),
        (reason: unknown) => reason,
      );
      expect((error as NodeJS.ErrnoException).code).to.equal('EADDRINUSE');
    } finally {
      blocker.close();
    }
  });

  it('closes at once when no request is open', async () => {
    const server = await listen(createApp(), 0);
    const started = Date.now();

    await closeServer(server);
    expect(Date.now() - started).to.be.below(1000);
    expect(server.listening).to.equal(false);
  });

  it('rejects when the server is not running', async () => {
    const server = await listen(createApp(), 0);
    await closeServer(server);

    const error: unknown = await closeServer(server).then(
      () => expect.fail('closeServer should have failed'),
      (reason: unknown) => reason,
    );
    expect((error as NodeJS.ErrnoException).code).to.equal('ERR_SERVER_NOT_RUNNING');
  });

  it('reports a shutdown that cannot finish because a request never ends', async () => {
    // A request that never gets an answer keeps closeServer waiting.
    const server = http.createServer(() => undefined);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    http.get(`http://localhost:${portOf(server)}/`).on('error', () => undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const started = Date.now();

    try {
      expect(await finishesWithin(closeServer(server), 100)).to.equal(false);
      expect(Date.now() - started).to.be.below(1000);
    } finally {
      server.closeAllConnections();
    }
  });
});

describe('finishesWithin', () => {
  it('resolves true when the task finishes in time', async () => {
    expect(await finishesWithin(Promise.resolve(), 1000)).to.equal(true);
  });

  it('resolves false when the time runs out first', async () => {
    const never = new Promise<void>(() => undefined);

    expect(await finishesWithin(never, 20)).to.equal(false);
  });

  it('still answers false in a process where nothing else is open', () => {
    // A step that hangs without holding a socket or timer: the deadline itself must keep
    // the process alive, or Node would exit quietly with code 0 as if shutdown worked.
    const appFile = path.resolve(__dirname, '../../src/app.ts').replace(/\\/g, '/');
    const script = `
      const { finishesWithin } = require(${JSON.stringify(appFile)});
      finishesWithin(new Promise(() => {}), 50).then((done) => console.log('result=' + done));
    `;
    const output = execFileSync(process.execPath, ['--import', 'tsx', '-e', script], {
      cwd: path.resolve(__dirname, '../..'),
      env: { ...process.env, NODE_ENV: 'test' },
      encoding: 'utf8',
      timeout: 20_000,
    });

    expect(output).to.include('result=false');
  });

  it('rejects with the error of a task that fails', async () => {
    const error: unknown = await finishesWithin(
      Promise.reject(new Error('close failed')),
      1000,
    ).then(
      () => expect.fail('finishesWithin should have failed'),
      (reason: unknown) => reason,
    );

    expect((error as Error).message).to.equal('close failed');
  });
});

describe('app-wide behaviour', () => {
  it('tells browsers not to store any /api answer, including preflight and body errors', async () => {
    const app = createApp();
    const responses = [
      await request(app)
        .options('/api/auth/login')
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', 'POST'),
      await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"email": '),
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'a'.repeat(1024 * 1024 + 1) }),
      await request(app).get('/api/does-not-exist'),
    ];

    expect(responses.map((response) => response.status)).to.deep.equal([204, 400, 413, 404]);
    for (const response of responses) {
      expect(response.headers['cache-control']).to.equal('no-store');
    }
  });

  it('answers a corrupt gzip body with a generic 400, not 500', async () => {
    const response = await request(createApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send(Buffer.from('this is not gzip data'));

    expect(response.status).to.equal(400);
    expect(response.body).to.deep.equal({
      success: false,
      error: { code: 'BAD_REQUEST', message: 'The request could not be processed.' },
    });
  });

  it('answers unknown routes with the standard 404 JSON', async () => {
    const response = await request(createApp()).get('/api/does-not-exist');

    expect(response.status).to.equal(404);
    expect(response.body).to.deep.equal({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route GET /api/does-not-exist was not found.' },
    });
  });

  it('answers malformed JSON with 400 and no internal details', async () => {
    const response = await request(createApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "ada@example.com", "password": ');

    expect(response.status).to.equal(400);
    expect(response.body).to.deep.equal({
      success: false,
      error: { code: 'INVALID_JSON', message: 'The request body is not valid JSON.' },
    });
  });

  it('rejects bodies larger than 1 MB with 413', async () => {
    const response = await request(createApp())
      .post('/api/auth/signup')
      .send({ name: 'x'.repeat(1024 * 1024 + 1) });

    expect(response.status).to.equal(413);
    expect(errorOf(response).code).to.equal('PAYLOAD_TOO_LARGE');
  });

  it('sets security headers with Helmet', async () => {
    const response = await request(createApp()).get('/api/health');

    expect(response.headers['x-content-type-options']).to.equal('nosniff');
    expect(response.headers['x-frame-options']).to.equal('SAMEORIGIN');
    expect(response.headers).to.have.property('content-security-policy');
    expect(response.headers).to.have.property('strict-transport-security');
    expect(response.headers).to.not.have.property('x-powered-by');
  });

  it('gives every response a request id for tracing logs', async () => {
    const response = await request(createApp()).get('/api/health');

    expect(response.headers['x-request-id']).to.match(/^[0-9a-f-]{36}$/);
  });

  describe('CORS', () => {
    it('allows the configured frontend origin with credentials', async () => {
      const response = await request(createApp())
        .options('/api/auth/login')
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', 'POST');

      expect(response.status).to.equal(204);
      expect(response.headers['access-control-allow-origin']).to.equal('http://localhost:5173');
      expect(response.headers['access-control-allow-credentials']).to.equal('true');
    });

    it('does not allow other origins', async () => {
      const response = await request(createApp())
        .options('/api/auth/login')
        .set('Origin', 'https://evil.example.com')
        .set('Access-Control-Request-Method', 'POST');

      expect(response.headers).to.not.have.property('access-control-allow-origin');
    });
  });
});
