import { Check, Circle } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { toApiError } from '../api/client';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { PasswordField } from '../components/ui/PasswordField';
import { TextField } from '../components/ui/TextField';
import { useAuth } from '../context/auth';
import { cn } from '../lib/cn';
import { firstInvalidField, formErrorMessage, serverFieldErrors } from '../lib/form-errors';
import {
  PASSWORD_RULES,
  validateEmail,
  validateName,
  validateNewPassword,
  validateSignup,
} from '../lib/validation';
import type { FieldErrors, SignupField } from '../lib/validation';

const FIELDS = ['name', 'email', 'password'] as const;
const validators: Record<SignupField, (value: string) => string | undefined> = {
  name: validateName,
  email: validateEmail,
  password: validateNewPassword,
};

function PasswordChecklist({ password, id }: { password: string; id: string }) {
  return (
    <ul id={id} className="mt-1 space-y-1" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const passes = rule.passes(password);
        return (
          <li
            key={rule.id}
            className={cn(
              'flex items-center gap-2 text-xs transition-colors',
              passes ? 'text-accent' : 'text-ink-muted',
            )}
          >
            {passes ? (
              <Check aria-hidden="true" className="size-3.5" />
            ) : (
              <Circle aria-hidden="true" className="size-3.5" />
            )}
            <span>
              {rule.label}
              <span className="sr-only">{passes ? ' (done)' : ' (not yet)'}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function SignupPage(): ReactElement {
  const { signup } = useAuth();
  const location = useLocation();
  const checklistId = useId();
  const [values, setValues] = useState<Record<SignupField, string>>({
    name: '',
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<FieldErrors<SignupField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const refs = { name: nameRef, email: emailRef, password: passwordRef };

  const updateField = (field: SignupField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field] !== undefined) {
      setErrors((current) => ({ ...current, [field]: validators[field](value) }));
    }
  };

  const checkFieldOnBlur = (field: SignupField) => {
    if (values[field] !== '') {
      setErrors((current) => ({ ...current, [field]: validators[field](values[field]) }));
    }
  };

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const found = validateSignup(values);
    setErrors(found);
    const invalid = firstInvalidField(FIELDS, found);
    if (invalid) {
      refs[invalid].current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
    } catch (error) {
      const apiError = toApiError(error);
      const fieldErrors = serverFieldErrors(apiError, FIELDS);
      setErrors(fieldErrors);
      const field = firstInvalidField(FIELDS, fieldErrors);
      if (field) {
        // e.g. "An account with this email already exists." shown under the email field.
        refs[field].current?.focus();
      } else {
        setFormError(formErrorMessage(apiError));
      }
      setSubmitting(false);
    }
  };

  return (
    <>
      <title>Create account · Notes</title>
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
        Create your account
      </h1>
      <p className="mt-2 text-ink-muted">It takes less than a minute.</p>

      {formError && (
        <Alert tone="error" className="mt-6">
          {formError}
        </Alert>
      )}

      <form noValidate onSubmit={(event) => void onSubmit(event)} className="mt-6 space-y-5">
        <TextField
          label="Name"
          name="name"
          autoComplete="name"
          required
          maxLength={200}
          readOnly={submitting}
          inputRef={nameRef}
          value={values.name}
          error={errors.name}
          onChange={(event) => {
            updateField('name', event.target.value);
          }}
          onBlur={() => {
            checkFieldOnBlur('name');
          }}
        />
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
          autoComplete="new-password"
          required
          readOnly={submitting}
          inputRef={passwordRef}
          value={values.password}
          error={errors.password}
          hint={<PasswordChecklist password={values.password} id={checklistId} />}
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
          loadingText="Creating account…"
        >
          Create account
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-ink-muted">
        Already have an account?{' '}
        <Link
          to="/login"
          state={location.state as unknown}
          className="font-medium text-accent underline-offset-4 hover:underline"
        >
          Log in
        </Link>
      </p>
    </>
  );
}
