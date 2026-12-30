import type { ReactElement } from 'react';
import { cn } from '../../lib/cn';

interface LogoProps {
  className?: string;
}

/** The app's mark and name. The SVG is decorative; the word "Notes" is the accessible text. */
export function Logo({ className }: LogoProps): ReactElement {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8 shrink-0">
        <rect width="32" height="32" rx="8" className="fill-accent" />
        <path
          d="M10 9h9l4 4v10a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1Z"
          className="fill-paper"
        />
        <path
          d="M12.5 16h7M12.5 19.5h5"
          className="stroke-accent"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-serif text-xl font-semibold tracking-tight text-ink">Notes</span>
    </span>
  );
}
