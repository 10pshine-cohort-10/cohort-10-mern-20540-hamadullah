import {
  PASSWORD_RULES,
  validateEmail,
  validateLogin,
  validateName,
  validateNewPassword,
  validateSignup,
} from './validation';

describe('validation (same rules and messages as the backend)', () => {
  it('validates names', () => {
    expect(validateName('  ')).toBe('Name is required.');
    expect(validateName('a'.repeat(101))).toBe('Name must be at most 100 characters.');
    expect(validateName('  Ada ')).toBeUndefined();
  });

  it('validates emails', () => {
    expect(validateEmail('')).toBe('Email is required.');
    expect(validateEmail('ada')).toBe('Enter a valid email address.');
    expect(validateEmail('ada@example')).toBe('Enter a valid email address.');
    expect(validateEmail(`${'a'.repeat(250)}@x.com`)).toBe('Email must be at most 255 characters.');
    expect(validateEmail('  ada@example.com ')).toBeUndefined();
  });

  it('applies the signup password policy', () => {
    expect(validateNewPassword('')).toBe('Password is required.');
    expect(validateNewPassword('abc1')).toBe('Password must be at least 8 characters.');
    expect(validateNewPassword('12345678')).toBe('Password must contain at least one letter.');
    expect(validateNewPassword('abcdefgh')).toBe('Password must contain at least one number.');
    expect(validateNewPassword(`${'é'.repeat(37)}1`)).toBe('Password must be at most 72 bytes.');
    expect(validateNewPassword('secret123')).toBeUndefined();
  });

  it('accepts letters and digits from any language', () => {
    for (const password of ['پاکستان2026', 'contraseña7', 'пароль123', 'رمز١٢٣٤٥٦']) {
      expect(validateNewPassword(password)).toBeUndefined();
    }
  });

  it('reports each password rule for the live checklist', () => {
    const results = (password: string) => PASSWORD_RULES.map((rule) => rule.passes(password));

    expect(results('')).toEqual([false, false, false]);
    expect(results('abc')).toEqual([false, true, false]);
    expect(results('abcdefg1')).toEqual([true, true, true]);
  });

  it('returns only the fields that have errors', () => {
    expect(validateLogin({ email: 'ada@example.com', password: '' })).toEqual({
      password: 'Password is required.',
    });
    expect(validateLogin({ email: 'ada@example.com', password: 'x' })).toEqual({});
    expect(validateSignup({ name: '', email: 'bad', password: 'secret123' })).toEqual({
      name: 'Name is required.',
      email: 'Enter a valid email address.',
    });
  });
});
