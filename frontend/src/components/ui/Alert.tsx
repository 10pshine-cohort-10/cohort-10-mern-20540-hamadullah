import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '../../lib/cn';

type Tone = 'error' | 'info' | 'success';

interface AlertProps {
  tone: Tone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<Tone, string> = {
  error: 'border-danger/30 bg-danger-soft text-ink',
  info: 'border-accent/30 bg-accent-soft text-ink',
  success: 'border-accent/30 bg-accent-soft text-ink',
};

const icons = { error: CircleAlert, info: Info, success: CircleCheck };

/** Errors are announced immediately (role="alert"); info and success politely (role="status"). */
export function Alert({ tone, title, children, className }: AlertProps): ReactElement {
  const Icon = icons[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex animate-fade-in gap-3 rounded-[var(--radius-control)] border px-3.5 py-3 text-sm',
        toneClasses[tone],
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn('mt-0.5 size-4 shrink-0', tone === 'error' ? 'text-danger' : 'text-accent')}
      />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div className={cn(title && 'mt-0.5', 'text-ink-muted')}>{children}</div>
      </div>
    </div>
  );
}
