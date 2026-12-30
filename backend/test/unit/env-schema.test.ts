import { expect } from 'chai';
import { assertTestDatabaseName, isLoopbackHost, parseEnv } from '../../src/config/env-schema';

describe('env-schema', () => {
  describe('assertTestDatabaseName', () => {
    it('returns the name when it ends in _test', () => {
      expect(assertTestDatabaseName('notes_app_test')).to.equal('notes_app_test');
    });

    it('throws for a name that does not end in _test', () => {
      expect(() => assertTestDatabaseName('notes_app')).to.throw(/must end in "_test"/);
    });

    it('throws when _test appears but is not the suffix', () => {
      expect(() => assertTestDatabaseName('notes_test_app')).to.throw(/must end in "_test"/);
    });
  });

  describe('isLoopbackHost', () => {
    it('accepts local addresses', () => {
      expect(['localhost', 'LOCALHOST', '127.0.0.1', '::1'].every(isLoopbackHost)).to.equal(true);
    });

    it('rejects remote hosts', () => {
      expect(isLoopbackHost('db.example.com')).to.equal(false);
      expect(isLoopbackHost('10.0.0.5')).to.equal(false);
    });
  });

  describe('parseEnv', () => {
    it('applies defaults and uses DB_NAME outside of tests', () => {
      const config = parseEnv({ DB_USER: 'root' });

      expect(config.nodeEnv).to.equal('development');
      expect(config.isProduction).to.equal(false);
      expect(config.isTest).to.equal(false);
      expect(config.port).to.equal(4000);
      expect(config.database).to.deep.equal({
        host: 'localhost',
        port: 3306,
        user: 'root',
        password: '',
        name: 'notes_app',
        allowPublicKeyRetrieval: true,
      });
    });

    it('converts numeric strings to numbers', () => {
      const config = parseEnv({ DB_USER: 'root', PORT: '5001', DB_PORT: '3307' });

      expect(config.port).to.equal(5001);
      expect(config.database.port).to.equal(3307);
    });

    it('uses DB_NAME_TEST when NODE_ENV is test', () => {
      const config = parseEnv({ NODE_ENV: 'test', DB_USER: 'root', DB_NAME_TEST: 'my_test' });

      expect(config.isTest).to.equal(true);
      expect(config.database.name).to.equal('my_test');
    });

    it('only allows RSA public key retrieval for a local database', () => {
      const remote = parseEnv({ DB_USER: 'root', DB_HOST: 'db.example.com' });

      expect(remote.database.allowPublicKeyRetrieval).to.equal(false);
    });

    it('marks production', () => {
      expect(parseEnv({ NODE_ENV: 'production', DB_USER: 'root' }).isProduction).to.equal(true);
    });

    it('refuses a test database name that does not end in _test', () => {
      expect(() =>
        parseEnv({ NODE_ENV: 'test', DB_USER: 'root', DB_NAME_TEST: 'notes_app' }),
      ).to.throw(/must end in "_test"/);
    });

    it('refuses to run tests against the main database', () => {
      expect(() =>
        parseEnv({ NODE_ENV: 'test', DB_USER: 'root', DB_NAME: 'x_test', DB_NAME_TEST: 'x_test' }),
      ).to.throw('DB_NAME_TEST must be different from DB_NAME.');
    });

    it('reports a missing DB_USER', () => {
      expect(() => parseEnv({})).to.throw(/DB_USER: is required/);
    });

    it('reports an out-of-range port', () => {
      expect(() => parseEnv({ DB_USER: 'root', PORT: '70000' })).to.throw(/PORT/);
    });

    it('rejects database names with unsafe characters', () => {
      expect(() => parseEnv({ DB_USER: 'root', DB_NAME: 'notes; DROP' })).to.throw(/DB_NAME/);
    });

    it('rejects an unknown NODE_ENV', () => {
      expect(() => parseEnv({ DB_USER: 'root', NODE_ENV: 'staging' })).to.throw(/NODE_ENV/);
    });
  });
});
