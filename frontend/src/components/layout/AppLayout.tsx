import type { ReactElement } from 'react';
import { NotebookPen } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router';
import { UnsavedChangesProvider } from '../../context/UnsavedChangesProvider';
import { cn } from '../../lib/cn';
import { Logo } from '../ui/Logo';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

/** The frame around every logged-in page: header with navigation, theme toggle and account menu. */
export function AppLayout(): ReactElement {
  return (
    <UnsavedChangesProvider>
      <div className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-surface px-4 py-2 text-sm font-medium text-ink shadow-[var(--shadow-popover)] focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>

        <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
            <Link to="/" aria-label="Notes, go to your notes" className="rounded-md">
              <Logo />
            </Link>

            <nav aria-label="Main">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent-soft text-accent'
                      : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                  )
                }
              >
                <NotebookPen aria-hidden="true" className="size-4" />
                <span>My notes</span>
              </NavLink>
            </nav>

            <div className="ml-auto flex items-center gap-1">
              <ThemeToggle />
              <UserMenu />
            </div>
          </div>
        </header>

        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 outline-none sm:px-6 sm:py-10"
        >
          <Outlet />
        </main>
      </div>
    </UnsavedChangesProvider>
  );
}
