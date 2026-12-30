import bcrypt from 'bcrypt';
import { expect } from 'chai';
import { UniqueConstraintError } from 'sequelize';
import sinon from 'sinon';
import { userRepository } from '../../src/repositories/user.repository';
import { authService, toPublicUser } from '../../src/services/auth.service';
import { tokenService } from '../../src/services/token.service';
import { AppError } from '../../src/utils/app-error';
import { buildUser } from '../helpers/users';

async function expectAppError(
  promise: Promise<unknown>,
  status: number,
  code: string,
): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error).to.be.instanceOf(AppError);
    expect((error as AppError).statusCode).to.equal(status);
    expect((error as AppError).code).to.equal(code);
    return error as AppError;
  }
  return expect.fail(`expected AppError ${code}`);
}

describe('auth.service', () => {
  afterEach(() => {
    sinon.restore();
  });

  describe('toPublicUser', () => {
    it('never includes the password hash', () => {
      const publicUser = toPublicUser(buildUser());

      expect(publicUser).to.deep.equal({
        id: 7,
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-02T00:00:00Z'),
      });
      expect(publicUser).to.not.have.property('passwordHash');
    });
  });

  describe('signup', () => {
    const input = { name: 'Ada Lovelace', email: 'ada@example.com', password: 'secret123' };

    it('hashes the password, creates the user and returns a token', async () => {
      sinon.stub(userRepository, 'findByEmail').resolves(null);
      const create = sinon.stub(userRepository, 'create').resolves(buildUser());

      const result = await authService.signup(input);

      const saved = create.firstCall.args[0];
      expect(saved.name).to.equal('Ada Lovelace');
      expect(saved.email).to.equal('ada@example.com');
      expect(saved.passwordHash).to.not.equal('secret123');
      expect(await bcrypt.compare('secret123', saved.passwordHash)).to.equal(true);
      expect(result.user.id).to.equal(7);
      expect(tokenService.verify(result.token)).to.equal(7);
    });

    it('refuses an email that is already registered', async () => {
      sinon.stub(userRepository, 'findByEmail').resolves(buildUser());
      const create = sinon.stub(userRepository, 'create');

      const error = await expectAppError(authService.signup(input), 409, 'EMAIL_TAKEN');

      expect(error.details).to.deep.equal([
        { field: 'email', message: 'An account with this email already exists.' },
      ]);
      expect(create.called).to.equal(false);
    });

    it('reports EMAIL_TAKEN when two signups race and the unique index wins', async () => {
      sinon.stub(userRepository, 'findByEmail').resolves(null);
      sinon.stub(userRepository, 'create').rejects(new UniqueConstraintError({ message: 'dup' }));

      await expectAppError(authService.signup(input), 409, 'EMAIL_TAKEN');
    });

    it('lets other database errors through', async () => {
      const failure = new Error('connection lost');
      sinon.stub(userRepository, 'findByEmail').resolves(null);
      sinon.stub(userRepository, 'create').rejects(failure);

      try {
        await authService.signup(input);
        expect.fail('expected an error');
      } catch (error) {
        expect(error).to.equal(failure);
      }
    });
  });

  describe('login', () => {
    async function userWithPassword(password: string) {
      return buildUser({ passwordHash: await bcrypt.hash(password, 4) });
    }

    it('returns the user and a token for the right password', async () => {
      sinon.stub(userRepository, 'findByEmail').resolves(await userWithPassword('secret123'));

      const result = await authService.login({ email: 'ada@example.com', password: 'secret123' });

      expect(result.user.email).to.equal('ada@example.com');
      expect(tokenService.verify(result.token)).to.equal(7);
    });

    it('rejects a wrong password with INVALID_CREDENTIALS', async () => {
      sinon.stub(userRepository, 'findByEmail').resolves(await userWithPassword('secret123'));

      await expectAppError(
        authService.login({ email: 'ada@example.com', password: 'wrong999' }),
        401,
        'INVALID_CREDENTIALS',
      );
    });

    it('gives an unknown email exactly the same error as a wrong password', async () => {
      const findByEmail = sinon.stub(userRepository, 'findByEmail');
      findByEmail.onFirstCall().resolves(await userWithPassword('secret123'));
      findByEmail.onSecondCall().resolves(null);

      const wrongPassword = await expectAppError(
        authService.login({ email: 'ada@example.com', password: 'wrong999' }),
        401,
        'INVALID_CREDENTIALS',
      );
      const unknownEmail = await expectAppError(
        authService.login({ email: 'nobody@example.com', password: 'wrong999' }),
        401,
        'INVALID_CREDENTIALS',
      );

      expect(unknownEmail.toResponseBody()).to.deep.equal(wrongPassword.toResponseBody());
    });

    it('still runs a bcrypt comparison for an unknown email (similar response time)', async () => {
      sinon.stub(userRepository, 'findByEmail').resolves(null);
      const compare = sinon.spy(bcrypt, 'compare');

      await expectAppError(
        authService.login({ email: 'nobody@example.com', password: 'x' }),
        401,
        'INVALID_CREDENTIALS',
      );

      expect(compare.calledOnce).to.equal(true);
      expect(compare.firstCall.args[1]).to.match(/^\$2[aby]\$/);
    });
  });

  describe('getUserById', () => {
    it('returns the public user', async () => {
      sinon.stub(userRepository, 'findById').resolves(buildUser());

      expect((await authService.getUserById(7)).email).to.equal('ada@example.com');
    });

    it('fails with 401 when the account no longer exists', async () => {
      sinon.stub(userRepository, 'findById').resolves(null);

      await expectAppError(authService.getUserById(99), 401, 'UNAUTHENTICATED');
    });
  });
});
