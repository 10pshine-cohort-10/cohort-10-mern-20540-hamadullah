import { expect } from 'chai';
import { ZodError } from 'zod';
import { parseLogin, parseSignup } from '../../src/validators/auth.validators';

function fieldErrors(action: () => unknown): Record<string, string[]> {
  try {
    action();
  } catch (error) {
    expect(error).to.be.instanceOf(ZodError);
    const result: Record<string, string[]> = {};
    for (const issue of (error as ZodError).issues) {
      const field = issue.path.join('.') || 'body';
      (result[field] ??= []).push(issue.message);
    }
    return result;
  }
  return expect.fail('expected a ZodError');
}

describe('auth.validators', () => {
  describe('parseSignup', () => {
    it('trims the name and normalises the email', () => {
      expect(
        parseSignup({ name: '  Ada  ', email: '  ADA@Example.COM ', password: 'secret123' }),
      ).to.deep.equal({ name: 'Ada', email: 'ada@example.com', password: 'secret123' });
    });

    it('drops unknown fields', () => {
      const result = parseSignup({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'secret123',
        isAdmin: true,
      });

      expect(result).to.not.have.property('isAdmin');
    });

    it('reports every missing field', () => {
      expect(fieldErrors(() => parseSignup({}))).to.deep.equal({
        name: ['Name is required.'],
        email: ['Email is required.'],
        password: ['Password is required.'],
      });
    });

    it('rejects a body that is not an object', () => {
      expect(fieldErrors(() => parseSignup(undefined))).to.deep.equal({
        body: ['The request body must be a JSON object.'],
      });
    });

    it('rejects a blank name and a bad email', () => {
      const errors = fieldErrors(() =>
        parseSignup({ name: '   ', email: 'not-an-email', password: 'secret123' }),
      );

      expect(errors.name).to.deep.equal(['Name is required.']);
      expect(errors.email).to.deep.equal(['Enter a valid email address.']);
    });

    it('rejects names and emails that are too long', () => {
      const errors = fieldErrors(() =>
        parseSignup({
          name: 'a'.repeat(101),
          email: `${'a'.repeat(250)}@x.com`,
          password: 'secret123',
        }),
      );

      expect(errors.name).to.deep.equal(['Name must be at most 100 characters.']);
      expect(errors.email).to.deep.equal(['Email must be at most 255 characters.']);
    });

    it('enforces the password rules', () => {
      expect(fieldErrors(() => parseSignup({ name: 'A', email: 'a@b.co', password: 'abc1' })))
        .to.have.property('password')
        .that.includes('Password must be at least 8 characters.');
      expect(
        fieldErrors(() => parseSignup({ name: 'A', email: 'a@b.co', password: '12345678' })),
      ).to.deep.equal({ password: ['Password must contain at least one letter.'] });
      expect(
        fieldErrors(() => parseSignup({ name: 'A', email: 'a@b.co', password: 'abcdefgh' })),
      ).to.deep.equal({ password: ['Password must contain at least one number.'] });
    });

    it('accepts letters and digits from any language', () => {
      for (const password of ['پاکستان2026', 'contraseña7', 'пароль123', 'رمز١٢٣٤٥٦']) {
        expect(parseSignup({ name: 'A', email: 'a@b.co', password }).password).to.equal(password);
      }
    });

    it('rejects passwords longer than 72 bytes (bcrypt would silently ignore the rest)', () => {
      // "é" is 2 bytes in UTF-8, so 37 of them plus "1" is 75 bytes but only 38 characters.
      const errors = fieldErrors(() =>
        parseSignup({ name: 'A', email: 'a@b.co', password: `${'é'.repeat(37)}1` }),
      );

      expect(errors.password).to.deep.equal(['Password must be at most 72 bytes.']);
    });

    it('rejects values of the wrong type', () => {
      const errors = fieldErrors(() => parseSignup({ name: 5, email: [], password: true }));

      expect(Object.keys(errors)).to.deep.equal(['name', 'email', 'password']);
    });
  });

  describe('parseLogin', () => {
    it('normalises the email and keeps the password as typed', () => {
      expect(parseLogin({ email: ' Ada@Example.com', password: ' pass ' })).to.deep.equal({
        email: 'ada@example.com',
        password: ' pass ',
      });
    });

    it('does not apply signup strength rules', () => {
      expect(parseLogin({ email: 'a@b.co', password: 'x' }).password).to.equal('x');
    });

    it('requires both fields', () => {
      expect(fieldErrors(() => parseLogin({ email: '', password: '' }))).to.deep.equal({
        email: ['Email is required.'],
        password: ['Password is required.'],
      });
    });

    it('caps very long passwords', () => {
      expect(
        fieldErrors(() => parseLogin({ email: 'a@b.co', password: 'x'.repeat(1001) })),
      ).to.deep.equal({ password: ['Password is too long.'] });
    });
  });
});
