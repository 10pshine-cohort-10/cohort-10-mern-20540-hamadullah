import { Writable } from 'node:stream';
import { expect } from 'chai';
import { createLogger, serializeError } from '../../src/config/logger';
import { pathOnly } from '../../src/middlewares/request-logger';

describe('logger', () => {
  describe('serializeError', () => {
    it('keeps only type, message, stack and code', () => {
      const error = Object.assign(new Error('Duplicate entry'), {
        code: 'ER_DUP_ENTRY',
        sql: "INSERT INTO users VALUES ('ada@example.com', '$2b$12$hash')",
        parameters: ['secret'],
      });

      const logged = serializeError(error);

      expect(Object.keys(logged)).to.deep.equal(['type', 'message', 'stack', 'code']);
      expect(logged.code).to.equal('ER_DUP_ENTRY');
      expect(JSON.stringify(logged)).to.not.include('$2b$12$hash');
    });

    it('ignores non-string codes', () => {
      expect(serializeError(Object.assign(new Error('x'), { code: 42 }))).to.not.have.property(
        'code',
      );
    });

    it('handles values that are not errors', () => {
      expect(serializeError('oops')).to.deep.equal({
        type: 'string',
        message: 'Non-Error value thrown',
      });
    });
  });

  describe('createLogger', () => {
    it('writes JSON lines and redacts sensitive fields', () => {
      const lines: string[] = [];
      const destination = new Writable({
        write(chunk: Buffer, _encoding, callback) {
          lines.push(chunk.toString());
          callback();
        },
      });
      const logger = createLogger({ level: 'info', pretty: false }, destination);

      logger.info(
        {
          password: 'hunter22',
          user: { token: 'abc.def.ghi', passwordHash: 'h', content: '<p>diary</p>' },
          req: { headers: { cookie: 'notes_token=abc' } },
        },
        'hello',
      );

      const output = lines.join('');
      expect(output).to.include('"msg":"hello"');
      expect(output).to.include('"service":"notes-api"');
      for (const secret of ['hunter22', 'abc.def.ghi', '<p>diary</p>', 'notes_token=abc']) {
        expect(output).to.not.include(secret);
      }
    });

    it('creates a JSON logger when no destination is given', () => {
      expect(createLogger({ level: 'silent', pretty: false }).level).to.equal('silent');
    });
  });

  describe('pathOnly', () => {
    it('removes the query string', () => {
      expect(pathOnly('/api/notes?search=private')).to.equal('/api/notes');
      expect(pathOnly('/api/notes')).to.equal('/api/notes');
      expect(pathOnly(undefined)).to.equal('');
    });
  });
});
