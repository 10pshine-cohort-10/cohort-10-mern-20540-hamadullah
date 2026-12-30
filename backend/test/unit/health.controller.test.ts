import { expect } from 'chai';
import sinon from 'sinon';
import { getHealth } from '../../src/controllers/health.controller';
import { healthService } from '../../src/services/health.service';
import { createNext, createRequest, createResponse } from '../helpers/http';

describe('health.controller', () => {
  afterEach(() => {
    sinon.restore();
  });

  it('returns 200 when the database is up', async () => {
    sinon.stub(healthService, 'isDatabaseUp').resolves(true);
    const { res, status, json } = createResponse();
    const next = createNext();

    await getHealth(createRequest(), res, next);

    expect(status.calledOnceWithExactly(200)).to.equal(true);
    expect(json.firstCall.args[0]).to.deep.equal({
      success: true,
      data: { status: 'ok', database: 'up' },
    });
    expect(next.called).to.equal(false);
  });

  it('returns 503 when the database is down', async () => {
    sinon.stub(healthService, 'isDatabaseUp').resolves(false);
    const { res, status, json } = createResponse();

    await getHealth(createRequest(), res, createNext());

    expect(status.calledOnceWithExactly(503)).to.equal(true);
    expect(json.firstCall.args[0]).to.deep.equal({
      success: false,
      error: { code: 'SERVICE_UNAVAILABLE', message: 'The database is not reachable.' },
    });
  });

  it('passes unexpected errors to next()', async () => {
    const failure = new Error('boom');
    sinon.stub(healthService, 'isDatabaseUp').rejects(failure);
    const { res, status } = createResponse();
    const next = createNext();

    await getHealth(createRequest(), res, next);

    expect(next.calledOnceWithExactly(failure)).to.equal(true);
    expect(status.called).to.equal(false);
  });
});
