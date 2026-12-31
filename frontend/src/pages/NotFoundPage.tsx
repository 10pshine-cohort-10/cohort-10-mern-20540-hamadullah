import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { buttonClasses } from '../components/ui/button-classes';
import { Logo } from '../components/ui/Logo';

export function NotFoundPage(): ReactElement {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <title>Page not found · Notes</title>
      <Logo />
      <p className="mt-10 font-serif text-6xl font-semibold text-line-strong" aria-hidden="true">
        404
      </p>
      <h1 className="mt-2 font-serif text-2xl font-semibold text-ink">Page not found</h1>
      <p className="mt-2 max-w-sm text-ink-muted">
        The page you were looking for doesn’t exist or may have moved.
      </p>
      <Link to="/" className={buttonClasses('primary', 'md') + ' mt-8'}>
        Go to my notes
      </Link>
    </main>
  );
}
