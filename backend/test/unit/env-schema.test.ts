import { expect } from 'chai';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mysqlSecurityOptions } from '../../src/config/database';
import { assertTestDatabaseName, isLoopbackHost, parseEnv } from '../../src/config/env-schema';

/** The minimum valid environment: only DB_USER and JWT_SECRET are required. */
const required = { DB_USER: 'root', JWT_SECRET: 'x'.repeat(32) };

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
      const config = parseEnv(required);

      expect(config.nodeEnv).to.equal('development');
      expect(config.isProduction).to.equal(false);
      expect(config.isTest).to.equal(false);
      expect(config.port).to.equal(4000);
      expect(config.logLevel).to.equal('debug');
      expect(config.corsOrigins).to.deep.equal(['http://localhost:5173']);
      expect(config.database).to.deep.equal({
        host: 'localhost',
        port: 3306,
        user: 'root',
        password: '',
        name: 'notes_app',
        allowPublicKeyRetrieval: true,
        tls: { enabled: false, caFile: null },
      });
      expect(config.auth).to.deep.equal({
        jwtSecret: 'x'.repeat(32),
        tokenTtlSeconds: 24 * 60 * 60,
        bcryptSaltRounds: 12,
      });
      expect(config.loginRateLimit).to.deep.equal({ limit: 10, windowMs: 15 * 60 * 1000 });
    });

    it('treats empty values as not set', () => {
      const config = parseEnv({ ...required, LOG_LEVEL: '', BCRYPT_SALT_ROUNDS: '', PORT: '' });

      expect(config.logLevel).to.equal('debug');
      expect(config.auth.bcryptSaltRounds).to.equal(12);
      expect(config.port).to.equal(4000);
    });

    it('converts numeric strings to numbers', () => {
      const config = parseEnv({
        ...required,
        PORT: '5001',
        DB_PORT: '3307',
        JWT_EXPIRES_IN_MINUTES: '30',
        LOGIN_RATE_LIMIT_MAX: '3',
        LOGIN_RATE_LIMIT_WINDOW_MINUTES: '1',
      });

      expect(config.port).to.equal(5001);
      expect(config.database.port).to.equal(3307);
      expect(config.auth.tokenTtlSeconds).to.equal(1800);
      expect(config.loginRateLimit).to.deep.equal({ limit: 3, windowMs: 60_000 });
    });

    it('splits and trims a list of CORS origins', () => {
      const config = parseEnv({
        ...required,
        CORS_ORIGIN: 'http://localhost:5173, https://notes.example.com',
      });

      expect(config.corsOrigins).to.deep.equal([
        'http://localhost:5173',
        'https://notes.example.com',
      ]);
    });

    it('rejects a CORS origin that is not an http(s) URL', () => {
      expect(() => parseEnv({ ...required, CORS_ORIGIN: 'ftp://files.example.com' })).to.throw(
        /CORS_ORIGIN/,
      );
    });

    it('uses the test database, quiet logs and cheap hashing when NODE_ENV is test', () => {
      const config = parseEnv({ ...required, NODE_ENV: 'test', DB_NAME_TEST: 'my_test' });

      expect(config.isTest).to.equal(true);
      expect(config.database.name).to.equal('my_test');
      expect(config.logLevel).to.equal('silent');
      expect(config.auth.bcryptSaltRounds).to.equal(4);
    });

    it('uses info logs in production', () => {
      const config = parseEnv({ ...required, NODE_ENV: 'production' });

      expect(config.isProduction).to.equal(true);
      expect(config.logLevel).to.equal('info');
    });

    it('lets LOG_LEVEL and BCRYPT_SALT_ROUNDS override the defaults', () => {
      const config = parseEnv({ ...required, LOG_LEVEL: 'warn', BCRYPT_SALT_ROUNDS: '10' });

      expect(config.logLevel).to.equal('warn');
      expect(config.auth.bcryptSaltRounds).to.equal(10);
    });

    it('only allows RSA public key retrieval for a local database', () => {
      const remote = parseEnv({ ...required, DB_HOST: 'db.example.com' });

      expect(remote.database.allowPublicKeyRetrieval).to.equal(false);
    });

    it('turns TLS on by default for a remote database', () => {
      const remote = parseEnv({ ...required, DB_HOST: 'db.example.com' });

      expect(remote.database.tls).to.deep.equal({ enabled: true, caFile: null });
    });

    it('lets a local database use TLS, with an optional CA file', () => {
      const local = parseEnv({ ...required, DB_TLS: 'true', DB_TLS_CA_FILE: 'certs/ca.pem' });

      expect(local.database.tls).to.deep.equal({ enabled: true, caFile: 'certs/ca.pem' });
    });

    it('never allows a remote database without TLS', () => {
      expect(() => parseEnv({ ...required, DB_HOST: 'db.example.com', DB_TLS: 'false' })).to.throw(
        /DB_TLS cannot be "false" for a remote database/,
      );
    });

    it('refuses an IP address as DB_HOST whenever TLS is on, even with a CA file', () => {
      const cases = [
        { DB_HOST: '10.0.0.5' },
        { DB_HOST: '10.0.0.5', DB_TLS_CA_FILE: 'ca.pem' },
        { DB_HOST: '2001:db8::5', DB_TLS_CA_FILE: 'ca.pem' },
        { DB_HOST: '127.0.0.1', DB_TLS: 'true' },
      ];
      for (const env of cases) {
        expect(() => parseEnv({ ...required, ...env }), JSON.stringify(env)).to.throw(
          /is an IP address\. With TLS on, use the server's host name/,
        );
      }
    });

    it('still allows a local IP address without TLS', () => {
      const local = parseEnv({ ...required, DB_HOST: '127.0.0.1' });

      expect(local.database.tls).to.deep.equal({ enabled: false, caFile: null });
    });

    it('rejects a CA file without TLS, and DB_TLS values other than true or false', () => {
      expect(() => parseEnv({ ...required, DB_TLS: 'false', DB_TLS_CA_FILE: 'ca.pem' })).to.throw(
        /DB_TLS_CA_FILE is set but DB_TLS is "false"/,
      );
      expect(() => parseEnv({ ...required, DB_TLS: 'yes' })).to.throw(/DB_TLS/);
    });

    it('refuses a test database name that does not end in _test', () => {
      expect(() => parseEnv({ ...required, NODE_ENV: 'test', DB_NAME_TEST: 'notes_app' })).to.throw(
        /must end in "_test"/,
      );
    });

    it('refuses to run tests against the main database', () => {
      expect(() =>
        parseEnv({ ...required, NODE_ENV: 'test', DB_NAME: 'x_test', DB_NAME_TEST: 'x_test' }),
      ).to.throw('DB_NAME_TEST must be different from DB_NAME.');
    });

    it('treats database names that differ only in letter case as the same database', () => {
      expect(() =>
        parseEnv({
          ...required,
          NODE_ENV: 'test',
          DB_NAME: 'Notes_app_test',
          DB_NAME_TEST: 'notes_app_test',
        }),
      ).to.throw('DB_NAME_TEST must be different from DB_NAME.');
    });

    it('stores CORS origins the way browsers send them', () => {
      const config = parseEnv({
        ...required,
        CORS_ORIGIN: 'http://localhost:5173/, https://notes.example.com',
      });

      expect(config.corsOrigins).to.deep.equal([
        'http://localhost:5173',
        'https://notes.example.com',
      ]);
    });

    it('reports CORS entries that are not URLs as a configuration error, not a crash', () => {
      for (const value of ['not a url', 'http://', 'localhost:5173']) {
        expect(() => parseEnv({ ...required, CORS_ORIGIN: value }), value).to.throw(
          /Invalid environment variables:[\s\S]*CORS_ORIGIN.0: must be a list of http\(s\) origins/,
        );
      }
    });

    it('rejects CORS entries that are more than an origin', () => {
      for (const value of [
        'http://localhost:5173/app',
        'http://localhost:5173/?x=1',
        'ftp://a.b',
      ]) {
        expect(() => parseEnv({ ...required, CORS_ORIGIN: value }), value).to.throw(/CORS_ORIGIN/);
      }
    });

    it('caps the login rate-limit window at the longest timer Node.js can run', () => {
      const longest = parseEnv({ ...required, LOGIN_RATE_LIMIT_WINDOW_MINUTES: '35791' });

      expect(longest.loginRateLimit.windowMs).to.be.at.most(2_147_483_647);
      expect(() => parseEnv({ ...required, LOGIN_RATE_LIMIT_WINDOW_MINUTES: '35792' })).to.throw(
        /LOGIN_RATE_LIMIT_WINDOW_MINUTES/,
      );
    });

    it('reports a missing DB_USER and JWT_SECRET', () => {
      expect(() => parseEnv({})).to.throw(/DB_USER: is required[\s\S]*JWT_SECRET: is required/);
    });

    it('rejects a JWT_SECRET shorter than 32 characters', () => {
      expect(() => parseEnv({ ...required, JWT_SECRET: 'short' })).to.throw(
        /JWT_SECRET: must be at least 32 characters/,
      );
    });

    it('rejects bcrypt costs outside 4-15', () => {
      expect(() => parseEnv({ ...required, BCRYPT_SALT_ROUNDS: '3' })).to.throw(
        /BCRYPT_SALT_ROUNDS/,
      );
      expect(() => parseEnv({ ...required, BCRYPT_SALT_ROUNDS: '16' })).to.throw(
        /BCRYPT_SALT_ROUNDS/,
      );
    });

    it('reports an out-of-range port', () => {
      expect(() => parseEnv({ ...required, PORT: '70000' })).to.throw(/PORT/);
    });

    it('rejects database names with unsafe characters', () => {
      expect(() => parseEnv({ ...required, DB_NAME: 'notes; DROP' })).to.throw(/DB_NAME/);
    });

    it('rejects an unknown NODE_ENV or LOG_LEVEL', () => {
      expect(() => parseEnv({ ...required, NODE_ENV: 'staging' })).to.throw(/NODE_ENV/);
      expect(() => parseEnv({ ...required, LOG_LEVEL: 'loud' })).to.throw(/LOG_LEVEL/);
    });
  });

  describe('mysqlSecurityOptions', () => {
    const local = parseEnv(required).database;

    it('sends no TLS options to a local database without TLS', () => {
      expect(mysqlSecurityOptions(local)).to.deep.equal({ allowPublicKeyRetrieval: true });
    });

    it('verifies the certificate and host name of a remote database', () => {
      const remote = parseEnv({ ...required, DB_HOST: 'db.example.com' }).database;

      expect(mysqlSecurityOptions(remote)).to.deep.equal({
        allowPublicKeyRetrieval: false,
        ssl: { rejectUnauthorized: true, verifyIdentity: true, minVersion: 'TLSv1.2' },
      });
    });

    it('trusts the CA from DB_TLS_CA_FILE', () => {
      const folder = mkdtempSync(path.join(os.tmpdir(), 'notes-ca-'));
      try {
        const caFile = path.join(folder, 'ca.pem');
        writeFileSync(caFile, 'PEM DATA');
        const database = parseEnv({
          ...required,
          DB_HOST: 'db.example.com',
          DB_TLS_CA_FILE: caFile,
        }).database;
        const options = mysqlSecurityOptions(database);

        expect(options.ssl).to.deep.equal({
          rejectUnauthorized: true,
          verifyIdentity: true,
          minVersion: 'TLSv1.2',
          ca: 'PEM DATA',
        });
        expect(options.allowPublicKeyRetrieval).to.equal(false);
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    });

    it('reads a relative DB_TLS_CA_FILE from the backend folder, wherever the command runs', () => {
      const folder = mkdtempSync(path.join(os.tmpdir(), 'notes-ca-'));
      try {
        const caFile = path.join(folder, 'ca.pem');
        writeFileSync(caFile, 'RELATIVE PEM');
        const backendFolder = path.resolve(__dirname, '../..');
        const database = parseEnv({
          ...required,
          DB_HOST: 'db.example.com',
          DB_TLS_CA_FILE: path.relative(backendFolder, caFile),
        }).database;

        const startFolder = process.cwd();
        process.chdir(os.tmpdir());
        try {
          expect(mysqlSecurityOptions(database).ssl?.ca).to.equal('RELATIVE PEM');
        } finally {
          process.chdir(startFolder);
        }
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    });
  });
});
