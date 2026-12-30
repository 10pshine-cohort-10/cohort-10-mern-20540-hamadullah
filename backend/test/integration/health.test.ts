import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';

describe('GET /api/health', () => {
  it('reports that the API and database are up', async () => {
    const response = await request(createApp()).get('/api/health');

    expect(response.status).to.equal(200);
    expect(response.body).to.deep.equal({
      success: true,
      data: { status: 'ok', database: 'up' },
    });
  });

  it('does not reveal that the server runs Express', async () => {
    const response = await request(createApp()).get('/api/health');

    expect(response.headers).to.not.have.property('x-powered-by');
  });
});
