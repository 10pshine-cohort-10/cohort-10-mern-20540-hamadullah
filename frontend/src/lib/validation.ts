/*
 * Form rules. They mirror backend/src/validators/auth.validators.ts and use the same
 * messages, so the user sees the same text whether the browser or the server catches it.
 */

export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 255;
export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt only uses the first 72 bytes of a password. */
export const PASSWORD_MAX_BYTES = 72;

/*
 * name@domain where the domain has a dot with something on both sides. The domain is read as
 * one character, then up to the first dot, then the rest, so the pattern never backtracks.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@][^\s@.]*\.[^\s@]+$/;

export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

export interface PasswordRule {
  id: 'length' | 'letter' | 'number';
  label: string;
  passes: (password: string) => boolean;
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** Shown as a live checklist under the signup password field. */
export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: 'length',
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    passes: (password) => password.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: 'letter',
    label: 'At least one letter',
    passes: (password) => /\p{L}/u.test(password),
  },
  {
    id: 'number',
    label: 'At least one number',
    passes: (password) => /\p{N}/u.test(password),
  },
];

export function validateName(name: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed === '') {
    return 'Name is required.';
  }
  if (trimmed.length > NAME_MAX_LENGTH) {
    return `Name must be at most ${NAME_MAX_LENGTH} characters.`;
  }
  return undefined;
}

export function validateEmail(email: string): string | undefined {
  const trimmed = email.trim();
  if (trimmed === '') {
    return 'Email is required.';
  }
  if (trimmed.length > EMAIL_MAX_LENGTH) {
    return `Email must be at most ${EMAIL_MAX_LENGTH} characters.`;
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return undefined;
}

/** Signup: the full password policy. */
export function validateNewPassword(password: string): string | undefined {
  if (password === '') {
    return 'Password is required.';
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (byteLength(password) > PASSWORD_MAX_BYTES) {
    return `Password must be at most ${PASSWORD_MAX_BYTES} bytes.`;
  }
  if (!/\p{L}/u.test(password)) {
    return 'Password must contain at least one letter.';
  }
  if (!/\p{N}/u.test(password)) {
    return 'Password must contain at least one number.';
  }
  return undefined;
}

/** Login: only "is it filled in" (strength rules would hint at the signup policy). */
export function validateLoginPassword(password: string): string | undefined {
  return password === '' ? 'Password is required.' : undefined;
}

export type LoginField = 'email' | 'password';
export type SignupField = 'name' | 'email' | 'password';

export function validateLogin(values: Record<LoginField, string>): FieldErrors<LoginField> {
  return withoutEmpty({
    email: validateEmail(values.email),
    password: validateLoginPassword(values.password),
  });
}

export function validateSignup(values: Record<SignupField, string>): FieldErrors<SignupField> {
  return withoutEmpty({
    name: validateName(values.name),
    email: validateEmail(values.email),
    password: validateNewPassword(values.password),
  });
}

function withoutEmpty<Field extends string>(
  errors: Record<Field, string | undefined>,
): FieldErrors<Field> {
  const result: FieldErrors<Field> = {};
  for (const field of Object.keys(errors) as Field[]) {
    const message = errors[field];
    if (message !== undefined) {
      result[field] = message;
    }
  }
  return result;
}
