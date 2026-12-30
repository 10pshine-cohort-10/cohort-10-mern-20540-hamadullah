import { NotebookPen } from 'lucide-react';
import { useAuth } from '../context/auth';

/** Temporary home page. The real dashboard (note grid, search, filters) arrives in Phase 5. */
export function DashboardPage() {
  const { user } = useAuth();
  const firstName = user?.name.split(/\s+/)[0] ?? '';

  return (
    <>
      <title>My notes · Notes</title>
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        Welcome, {firstName}
      </h1>
      <p className="mt-2 text-ink-muted">This is your space for notes.</p>

      <section
        aria-labelledby="dashboard-placeholder"
        className="mt-10 flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface px-6 py-16 text-center"
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent">
          <NotebookPen aria-hidden="true" className="size-6" />
        </span>
        <h2 id="dashboard-placeholder" className="mt-4 font-serif text-xl font-semibold text-ink">
          Your notes will appear here
        </h2>
        <p className="mt-1 max-w-sm text-sm text-ink-muted">
          Creating, searching and pinning notes is the next step of this project.
        </p>
      </section>
    </>
  );
}
