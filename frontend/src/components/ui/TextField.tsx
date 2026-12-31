import { useId } from 'react';
import type { InputHTMLAttributes, ReactElement, ReactNode, Ref } from 'react';
import { cn } from '../../lib/cn';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  error?: string;
  hint?: ReactNode;
  /** Extra content inside the input box, on the right (e.g. a show/hide button). */
  trailing?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  /** Lets a wrapper (PasswordField) know the input's id. */
  id?: string;
}

/**
 * A labelled input. The error and hint are linked with aria-describedby,
 * and aria-invalid tells screen readers when the value is wrong.
 */
export function TextField({
  label,
  error,
  hint,
  trailing,
  inputRef,
  id,
  className,
  ...inputProps
}: TextFieldProps): ReactElement {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          ref={inputRef}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(
            'h-11 w-full rounded-[var(--radius-control)] border bg-surface px-3.5 text-[15px] text-ink',
            'placeholder:text-ink-muted transition-colors duration-150',
            'focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0',
            error ? 'border-danger' : 'border-control-border hover:border-ink-muted',
            trailing ? 'pr-12' : undefined,
          )}
          {...inputProps}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {hint && (
        <div id={hintId} className="text-xs text-ink-muted">
          {hint}
        </div>
      )}
      {error && (
        <p id={errorId} className="animate-fade-in text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
