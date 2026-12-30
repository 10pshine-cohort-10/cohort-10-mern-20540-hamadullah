import type { ReactElement } from 'react';
import { Outlet } from 'react-router';
import { Logo } from '../ui/Logo';
import { ThemeToggle } from './ThemeToggle';

/** Two columns on large screens (quiet "paper" panel + form); just the form on phones. */
export function AuthLayout(): ReactElement {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="ruled-paper hidden flex-col justify-between border-r border-line p-12 lg:flex">
        <Logo />
        <figure className="max-w-md">
          <blockquote className="font-serif text-[2.1rem] leading-[1.25] font-medium text-ink">
            A quiet place for the thoughts you want to keep.
          </blockquote>
          <figcaption className="mt-5 text-sm text-ink-muted">
            Write, pin and find your notes. They are private to your account.
          </figcaption>
        </figure>
        <p className="text-xs text-ink-muted">Notes · 10Pearls Shine</p>
      </aside>

      <div className="flex flex-col">
        <div className="flex items-center justify-between px-4 pt-4 sm:px-6 lg:justify-end">
          <span className="lg:hidden">
            <Logo />
          </span>
          <ThemeToggle />
        </div>
        <main className="flex flex-1 items-center justify-center px-4 pt-6 pb-16 sm:px-6">
          <div className="w-full max-w-sm animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
