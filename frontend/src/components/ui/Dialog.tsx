import { useEffect, useId, useRef } from 'react';
import type { KeyboardEvent, ReactNode, ReactPortal, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/cn';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Called on Escape, on a click outside, or by the dialog's own buttons. */
  onClose: () => void;
  /** "alertdialog" for questions that need an answer, such as "Delete this note?". */
  role?: 'dialog' | 'alertdialog';
  /** The element to focus when the dialog opens; otherwise the first button or field. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
}

/**
 * A modal dialog. While open, Tab stays inside it, Escape closes it, the page behind
 * does not scroll, and focus returns to where it was once it closes.
 */
export function Dialog({
  open,
  title,
  description,
  children,
  onClose,
  role = 'dialog',
  initialFocusRef,
  className,
}: DialogProps): ReactPortal | null {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  // Keeps the latest onClose without re-running the open/close effect.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const first =
      initialFocusRef?.current ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panelRef.current)?.focus();

    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      previouslyFocused?.focus();
    };
  }, [open, initialFocusRef]);

  // When the focused button becomes disabled (e.g. "Deleting…"), the browser drops focus to
  // the page behind the dialog, where Tab is no longer trapped. Keep it on the dialog itself.
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) {
      return;
    }
    const active = document.activeElement;
    const lostFocus =
      active === null ||
      active === document.body ||
      (panel.contains(active) && active.matches(':disabled'));
    if (lostFocus) {
      panel.focus();
    }
  });

  if (!open) {
    return null;
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (event.key !== 'Tab' || !panelRef.current) {
      return;
    }
    // Keep Tab and Shift+Tab inside the dialog.
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const firstItem = focusable[0];
    const lastItem = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === firstItem) {
      event.preventDefault();
      lastItem.focus();
    } else if (!event.shiftKey && document.activeElement === lastItem) {
      event.preventDefault();
      firstItem.focus();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <div
        aria-hidden="true"
        data-testid="dialog-backdrop"
        className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]"
        onClick={() => {
          onCloseRef.current();
        }}
      />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={cn(
          // On a short screen (or zoomed in) the dialog scrolls inside instead of being cut off.
          'relative max-h-[calc(100dvh-2rem)] w-full max-w-md animate-pop-in overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-[var(--shadow-popover)] outline-none',
          className,
        )}
      >
        <h2 id={titleId} className="font-serif text-xl font-semibold text-ink">
          {title}
        </h2>
        {description && (
          <div id={descriptionId} className="mt-2 text-sm text-ink-muted">
            {description}
          </div>
        )}
        <div className="mt-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
