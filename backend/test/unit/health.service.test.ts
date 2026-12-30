import { expect } from 'chai';
import sinon from 'sinon';
import { sequelize } from '../../src/config/database';
import { healthService } from '../../src/services/health.service';

describe('health.service', () => {
  afterEach(() => {
    sinon.restore();
  });

  it('returns true when the database answers', async () => {
    sinon.stub(sequelize, 'authenticate').resolves();

    expect(await healthService.isDatabaseUp()).to.equal(true);
  });

  it('returns false when the database cannot be reached', async () => {
    sinon.stub(sequelize, 'authenticate').rejects(new Error('ECONNREFUSED'));

    expect(await healthService.isDatabaseUp()).to.equal(false);
  });
});
