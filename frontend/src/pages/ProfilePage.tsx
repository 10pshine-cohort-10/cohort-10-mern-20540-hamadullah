import { CalendarDays, LogOut, Mail, NotebookPen, RotateCw, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';
import { toApiError } from '../api/client';
import { notesApi } from '../api/notes';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { useAuth } from '../context/auth';
import { formatDate } from '../lib/time';
import { initials } from '../lib/initials';

type CountResult = { attempt: number; count: number | null };

/** Name, email, join date, how many notes I have, and a logout button. */
export function ProfilePage(): ReactElement | null {
  const { user, logout } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<CountResult | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  /** Set when the server did not confirm the logout, so the user is still logged in. */
  const [logoutError, setLogoutError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    notesApi.count(controller.signal).then(
      (count) => {
        if (active) {
          setResult({ attempt, count });
        }
      },
      () => {
        if (active) {
          setResult({ attempt, count: null });
        }
      },
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  if (!user) {
    // ProtectedRoute only renders this page for a logged-in user.
    return null;
  }

  const onLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      // On success the user is logged out and the app leaves this page.
      await logout();
    } catch (error) {
      setLogoutError(toApiError(error).message);
      setLoggingOut(false);
    }
  };

  let noteCount: ReactNode;
  if (result?.attempt !== attempt) {
    noteCount = (
      <>
        <span className="sr-only">Loading…</span>
        <Skeleton className="inline-block h-5 w-16 align-middle" />
      </>
    );
  } else if (result.count === null) {
    noteCount = (
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-danger">Couldn’t load</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setAttempt((count) => count + 1);
          }}
        >
          <RotateCw aria-hidden="true" className="size-3.5" />
          Try again
        </Button>
      </span>
    );
  } else {
    noteCount = (
      <Link to="/" className="text-accent underline-offset-2 hover:underline">
        {result.count === 1 ? '1 note' : `${String(result.count)} notes`}
      </Link>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <title>Profile · Notes</title>
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        Your profile
      </h1>

      <section
        aria-labelledby="profile-name"
        className="mt-8 animate-fade-in rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]"
      >
        <div className="flex items-center gap-4 border-b border-line p-6">
          <span
            aria-hidden="true"
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-accent-soft font-serif text-2xl font-semibold text-accent"
          >
            {initials(user.name)}
          </span>
          <div className="min-w-0">
            <h2 id="profile-name" className="truncate font-serif text-2xl font-semibold text-ink">
              {user.name}
            </h2>
            <p className="truncate text-ink-muted">{user.email}</p>
          </div>
        </div>

        <dl className="divide-y divide-line">
          <Detail icon={UserRound} label="Name">
            {user.name}
          </Detail>
          <Detail icon={Mail} label="Email">
            {user.email}
          </Detail>
          <Detail icon={CalendarDays} label="Joined">
            <time dateTime={user.createdAt}>{formatDate(user.createdAt)}</time>
          </Detail>
          <Detail icon={NotebookPen} label="Total notes">
            <span aria-live="polite">{noteCount}</span>
          </Detail>
        </dl>

        {logoutError && (
          <Alert tone="error" title="You are still logged in" className="m-4 sm:mx-6">
            We could not log you out. {logoutError}
          </Alert>
        )}
        <div className="flex justify-end border-t border-line p-4 sm:p-6">
          <Button
            variant="secondary"
            loading={loggingOut}
            loadingText="Logging out…"
            onClick={() => {
              void onLogout();
            }}
          >
            <LogOut aria-hidden="true" className="size-4" />
            {logoutError ? 'Try again' : 'Log out'}
          </Button>
        </div>
      </section>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-center sm:gap-6">
      <dt className="flex w-40 shrink-0 items-center gap-2 text-sm text-ink-muted">
        <Icon aria-hidden="true" className="size-4" />
        {label}
      </dt>
      <dd className="min-w-0 break-words text-ink">{children}</dd>
    </div>
  );
}
