import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import { Link } from 'react-router';
import { toApiError } from '../../api/client';
import { useAuth } from '../../context/auth';
import { useUnsavedChanges } from '../../context/unsaved-changes';
import { initials } from '../../lib/initials';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Spinner } from '../ui/Spinner';

const itemClasses =
  'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-muted focus-visible:bg-surface-muted disabled:opacity-60';

/**
 * The account menu in the header. Keyboard: Enter, Space or ↓ opens it,
 * ↑/↓/Home/End move between items, Escape closes it and returns focus to the button.
 */
export function UserMenu(): ReactElement | null {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { hasUnsavedChanges } = useUnsavedChanges();
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  /** Set when the server did not confirm the logout, so the user is still logged in. */
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<(HTMLElement | null)[]>([]);
  const menuId = useId();

  const focusItem = (index: number) => {
    const items = itemsRef.current;
    if (items.length === 0) {
      return;
    }
    items[(index + items.length) % items.length]?.focus();
  };

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) {
      buttonRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    focusItem(0);
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  if (!user) {
    return null;
  }

  const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = itemsRef.current.indexOf(document.activeElement as HTMLElement | null);
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
      case 'ArrowDown':
        event.preventDefault();
        focusItem(current + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        focusItem(current - 1);
        break;
      case 'Home':
        event.preventDefault();
        focusItem(0);
        break;
      case 'End':
        event.preventDefault();
        focusItem(itemsRef.current.length - 1);
        break;
      default:
        break;
    }
  };

  const onLogout = async () => {
    setLoggingOut(true);
    try {
      // On success the user is logged out and this menu disappears.
      await logout();
    } catch (error) {
      if (open) {
        // The menu closes and focus goes to the account button, where it returns after the dialog.
        close(true);
      }
      setLogoutError(toApiError(error).message);
      setLoggingOut(false);
    }
  };

  const closeLogoutDialog = () => {
    setConfirmingLogout(false);
    setLogoutError(null);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${user.name}`}
        onClick={() => {
          setOpen((current) => !current);
        }}
        onKeyDown={onButtonKeyDown}
        className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-surface-muted"
      >
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent"
        >
          {initials(user.name)}
        </span>
        <span className="hidden max-w-[10rem] truncate text-sm font-medium text-ink sm:block">
          {user.name}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 text-ink-muted" />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          tabIndex={-1}
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 z-40 mt-2 w-64 origin-top-right animate-pop-in rounded-[var(--radius-card)] border border-line bg-surface p-1.5 shadow-[var(--shadow-popover)]"
        >
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-sm text-ink-muted">{user.email}</p>
          </div>
          <div className="my-1 h-px bg-line" role="separator" />
          <Link
            ref={(element) => {
              itemsRef.current[0] = element;
            }}
            to="/profile"
            role="menuitem"
            onClick={() => {
              close(false);
            }}
            className={itemClasses}
          >
            <UserRound aria-hidden="true" className="size-4 text-ink-muted" />
            Profile
          </Link>
          <button
            ref={(element) => {
              itemsRef.current[1] = element;
            }}
            type="button"
            role="menuitem"
            disabled={loggingOut}
            onClick={() => {
              if (hasUnsavedChanges) {
                // Logging out deletes unsaved drafts, so ask first. Focus goes back to the
                // account button, so it returns there when the question is closed.
                close(true);
                setConfirmingLogout(true);
              } else {
                void onLogout();
              }
            }}
            className={itemClasses}
          >
            {loggingOut ? (
              <Spinner />
            ) : (
              <LogOut aria-hidden="true" className="size-4 text-ink-muted" />
            )}
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmingLogout || logoutError !== null}
        title={logoutError === null ? 'Log out and lose your changes?' : 'You are still logged in'}
        description={
          logoutError === null ? (
            'Your note has changes that are not saved. Logging out deletes them from this browser.'
          ) : (
            <span role="alert">We could not log you out. {logoutError} Nothing was deleted.</span>
          )
        }
        confirmLabel={logoutError === null ? 'Log out' : 'Try again'}
        busyLabel="Logging out…"
        cancelLabel={hasUnsavedChanges ? 'Keep editing' : 'Stay logged in'}
        danger={logoutError === null || hasUnsavedChanges}
        busy={loggingOut}
        onConfirm={() => {
          void onLogout();
        }}
        onCancel={closeLogoutDialog}
      />
    </div>
  );
}
