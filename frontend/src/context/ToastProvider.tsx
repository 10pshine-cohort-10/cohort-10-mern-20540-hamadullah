import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '../lib/cn';
import { ToastContext } from './toast';
import type { Toast, ToastTone } from './toast';

/** How long a message stays on screen. */
export const TOAST_DURATION_MS = 5000;
/** Older messages are dropped so the stack never covers the page. */
const MAX_TOASTS = 3;

const icons = { success: CircleCheck, error: CircleAlert, info: Info };

/**
 * Shows short messages ("Note deleted"). They are announced by screen readers:
 * errors immediately (role="alert"), others politely (role="status").
 */
export function ToastProvider({ children }: { children: ReactNode }): ReactElement {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = nextId.current;
      nextId.current += 1;
      setToasts((current) => [...current, { id, tone, message }].slice(-MAX_TOASTS));
      timers.current.set(
        id,
        window.setTimeout(() => {
          dismiss(id);
        }, TOAST_DURATION_MS),
      );
    },
    [dismiss],
  );

  // Stop pending timers when the app unmounts.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => {
        window.clearTimeout(timer);
      });
    };
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext value={value}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end"
      >
        {toasts.map((toast) => {
          const Icon = icons[toast.tone];
          return (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto flex w-full max-w-sm animate-pop-in items-start gap-3 rounded-[var(--radius-control)] border bg-surface px-4 py-3 text-sm text-ink shadow-[var(--shadow-popover)]',
                toast.tone === 'error' ? 'border-danger/40' : 'border-line',
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn(
                  'mt-0.5 size-4 shrink-0',
                  toast.tone === 'error' ? 'text-danger' : 'text-accent',
                )}
              />
              <p className="min-w-0 flex-1">{toast.message}</p>
              <button
                type="button"
                onClick={() => {
                  dismiss(toast.id);
                }}
                aria-label="Dismiss notification"
                className="-m-1 rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext>
  );
}
