import { expect } from 'chai';
import { UniqueConstraintError } from 'sequelize';
import { userRepository } from '../../src/repositories/user.repository';
import { resetDatabase } from '../helpers/database';

describe('user.repository (database)', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  const data = { name: 'Ada', email: 'ada@example.com', passwordHash: 'hash' };

  it('creates a user and finds it by email and by id', async () => {
    const created = await userRepository.create(data);

    const byEmail = await userRepository.findByEmail('ada@example.com');
    const byId = await userRepository.findById(created.id);

    expect(byEmail?.id).to.equal(created.id);
    expect(byId?.email).to.equal('ada@example.com');
    expect(byId?.passwordHash).to.equal('hash');
    expect(byId?.createdAt).to.be.instanceOf(Date);
  });

  it('returns null for an unknown email or id', async () => {
    expect(await userRepository.findByEmail('nobody@example.com')).to.equal(null);
    expect(await userRepository.findById(999_999)).to.equal(null);
  });

  it('enforces unique emails in the database', async () => {
    await userRepository.create(data);

    try {
      await userRepository.create({ ...data, name: 'Copy' });
      expect.fail('expected a UniqueConstraintError');
    } catch (error) {
      expect(error).to.be.instanceOf(UniqueConstraintError);
    }
  });
});
