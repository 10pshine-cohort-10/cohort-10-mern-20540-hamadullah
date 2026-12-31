import type { ReactElement } from 'react';
import { cn } from '../../lib/cn';

interface SpinnerProps {
  className?: string;
}

/** A decorative spinner. Pair it with visible or screen-reader text that says what is loading. */
export function Spinner({ className }: SpinnerProps): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent',
        className,
      )}
    />
  );
}
