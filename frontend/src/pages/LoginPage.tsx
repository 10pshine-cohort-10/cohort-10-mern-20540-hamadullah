import { useRef, useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { toApiError } from '../api/client';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { PasswordField } from '../components/ui/PasswordField';
import { TextField } from '../components/ui/TextField';
import { useAuth } from '../context/auth';
import { hasDrafts } from '../lib/drafts';
import { firstInvalidField, formErrorMessage, serverFieldErrors } from '../lib/form-errors';
import { validateEmail, validateLogin, validateLoginPassword } from '../lib/validation';
import type { FieldErrors, LoginField } from '../lib/validation';

const FIELDS = ['email', 'password'] as const;
const validators: Record<LoginField, (value: string) => string | undefined> = {
  email: validateEmail,
  password: validateLoginPassword,
};

export function LoginPage(): ReactElement {
  const { login, endReason, clearEndReason } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState<Record<LoginField, string>>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<LoginField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const refs = { email: emailRef, password: passwordRef };

  const updateField = (field: LoginField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    // Once a field shows an error, re-check it as the user types so it clears when fixed.
    if (errors[field] !== undefined) {
      setErrors((current) => ({ ...current, [field]: validators[field](value) }));
    }
  };

  const checkFieldOnBlur = (field: LoginField) => {
    if (values[field] !== '') {
      setErrors((current) => ({ ...current, [field]: validators[field](values[field]) }));
    }
  };

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearEndReason();
    setFormError(null);

    const found = validateLogin(values);
    setErrors(found);
    const invalid = firstInvalidField(FIELDS, found);
    if (invalid) {
      refs[invalid].current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      // On success the router sends the user on (see PublicOnlyRoute).
      await login({ email: values.email.trim(), password: values.password });
    } catch (error) {
      const apiError = toApiError(error);
      const fieldErrors = serverFieldErrors(apiError, FIELDS);
      setErrors(fieldErrors);
      setFormError(formErrorMessage(apiError));
      setSubmitting(false);
    }
  };

  return (
    <>
      <title>Log in · Notes</title>
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-2 text-ink-muted">Log in to pick up where you left off.</p>

      <div className="mt-6 space-y-3" aria-live="polite">
        {endReason === 'expired' && (
          <Alert tone="info" title="Your session has expired">
            Please log in again. We’ll take you back to where you were.
            {hasDrafts() && ' Your unsaved note is kept in this tab and will be restored.'}
          </Alert>
        )}
        {endReason === 'logged-out' && <Alert tone="success">You have been logged out.</Alert>}
        {formError && <Alert tone="error">{formError}</Alert>}
      </div>

      <form noValidate onSubmit={(event) => void onSubmit(event)} className="mt-6 space-y-5">
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          readOnly={submitting}
          inputRef={emailRef}
          value={values.email}
          error={errors.email}
          onChange={(event) => {
            updateField('email', event.target.value);
          }}
          onBlur={() => {
            checkFieldOnBlur('email');
          }}
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          required
          readOnly={submitting}
          inputRef={passwordRef}
          value={values.password}
          error={errors.password}
          onChange={(event) => {
            updateField('password', event.target.value);
          }}
          onBlur={() => {
            checkFieldOnBlur('password');
          }}
        />
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={submitting}
          loadingText="Logging in…"
        >
          Log in
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-ink-muted">
        New here?{' '}
        <Link
          to="/signup"
          state={location.state as unknown}
          className="font-medium text-accent underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </>
  );
}
