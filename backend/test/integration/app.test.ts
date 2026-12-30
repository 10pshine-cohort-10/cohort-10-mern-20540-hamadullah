import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { errorOf } from '../helpers/api';

describe('app-wide behaviour', () => {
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
