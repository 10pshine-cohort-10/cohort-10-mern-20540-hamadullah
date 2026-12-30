import type { ReactElement } from 'react';
import { cn } from '../../lib/cn';

/** A grey placeholder shown while content loads. Hidden from screen readers. */
export function Skeleton({ className }: { className?: string }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none',
        className,
      )}
    />
  );
}
