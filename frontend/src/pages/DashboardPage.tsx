import { NotebookPen, Pin, Plus, RotateCw, SearchX } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { toApiError } from '../api/client';
import { notesApi } from '../api/notes';
import type { NoteSummary } from '../api/notes';
import { NoteCard, NoteCardSkeleton } from '../components/notes/NoteCard';
import { NotesToolbar } from '../components/notes/NotesToolbar';
import { Pagination } from '../components/notes/Pagination';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { buttonClasses } from '../components/ui/button-classes';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/auth';
import { useToast } from '../context/toast';
import { useNotePage } from '../hooks/useNotePage';
import { isFiltered, parseDashboardQuery, toSearchParams } from '../lib/dashboard-query';
import type { DashboardQuery } from '../lib/dashboard-query';

const SKELETON_COUNT = 6;

/** The home page: the user's notes as a searchable, sortable, paged grid. */
export function DashboardPage(): ReactElement {
  const { user } = useAuth();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(() => parseDashboardQuery(searchParams), [searchParams]);
  const { page, error, loading, reload } = useNotePage(query);

  /** Notes whose pin request is still running (several can run at once). */
  const [pinningIds, setPinningIds] = useState<ReadonlySet<number>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<NoteSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  /** Puts a new query in the URL. Each change is a history entry unless `replace` is set. */
  const changeQuery = useCallback(
    (changes: Partial<DashboardQuery>, replace = false) => {
      setSearchParams(toSearchParams({ ...query, ...changes }), { replace });
    },
    [query, setSearchParams],
  );

  const handleSearch = useCallback(
    (search: string) => {
      // Refining a search ("not" → "notes") replaces the history entry, so Back
      // does not step through every keystroke. Starting or clearing a search adds one.
      const refining = query.search.trim() !== '' && search.trim() !== '';
      changeQuery({ search, page: 1 }, refining);
    },
    [query.search, changeQuery],
  );

  const goToPage = (pageNumber: number) => {
    changeQuery({ page: pageNumber });
    window.scrollTo({ top: 0 });
  };

  const togglePin = async (note: NoteSummary) => {
    setPinningIds((current) => new Set(current).add(note.id));
    try {
      await notesApi.update(note.id, { isPinned: !note.isPinned });
      notify(note.isPinned ? 'Note unpinned.' : 'Note pinned to the top.');
    } catch (err) {
      const apiError = toApiError(err);
      notify(apiError.status === 404 ? 'That note no longer exists.' : apiError.message, 'error');
    } finally {
      setPinningIds((current) => {
        const next = new Set(current);
        next.delete(note.id);
        return next;
      });
      reload();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) {
      return;
    }
    setDeleting(true);
    try {
      await notesApi.remove(deleteTarget.id);
      notify('Note deleted.');
    } catch (err) {
      const apiError = toApiError(err);
      // A 404 means it is already gone (deleted in another tab), which is what the user wanted.
      const gone = apiError.status === 404;
      notify(gone ? 'That note was already deleted.' : apiError.message, gone ? 'info' : 'error');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
    // Reload whatever the URL asks for now (it may have changed while deleting). If the
    // page became empty, the check below moves to the last page that still has notes.
    reload();
  };

  const firstName = user?.name.split(/\s+/)[0] ?? '';
  const pagination = page?.pagination;

  // A page number past the end (old bookmark, or notes deleted elsewhere) jumps to the last page.
  if (pagination && query.page > Math.max(pagination.totalPages, 1)) {
    const lastPage = Math.max(pagination.totalPages, 1);
    return (
      <Navigate replace to={{ search: toSearchParams({ ...query, page: lastPage }).toString() }} />
    );
  }

  let body: ReactNode;
  if (error) {
    body = (
      <div className="mt-8 flex flex-col items-start gap-4">
        <Alert tone="error" title="We couldn’t load your notes" className="w-full">
          {error.message}
        </Alert>
        <Button variant="secondary" onClick={reload}>
          <RotateCw aria-hidden="true" className="size-4" />
          Try again
        </Button>
      </div>
    );
  } else if (loading || !page) {
    body = (
      <div aria-busy="true" className="mt-8">
        <p role="status" className="sr-only">
          Loading notes…
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <NoteCardSkeleton key={index} />
          ))}
        </div>
      </div>
    );
  } else if (page.notes.length === 0) {
    body = <EmptyState query={query} onChange={changeQuery} />;
  } else {
    body = (
      <>
        <ul className="mt-8 grid animate-fade-in gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {page.notes.map((note) => (
            <li key={note.id}>
              <NoteCard
                note={note}
                pinBusy={pinningIds.has(note.id)}
                onTogglePin={(target) => void togglePin(target)}
                onDelete={setDeleteTarget}
              />
            </li>
          ))}
        </ul>
        <Pagination pagination={page.pagination} onPageChange={goToPage} />
      </>
    );
  }

  return (
    <>
      <title>My notes · Notes</title>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            My notes
          </h1>
          <p className="mt-1 text-ink-muted">Welcome back, {firstName}.</p>
        </div>
        <Link to="/notes/new" className={buttonClasses('primary', 'md')}>
          <Plus aria-hidden="true" className="size-4" />
          New note
        </Link>
      </div>

      <div className="mt-8">
        <NotesToolbar
          query={query}
          onSearch={handleSearch}
          onPinnedOnlyChange={(pinnedOnly) => {
            changeQuery({ pinnedOnly, page: 1 });
          }}
          onSortChange={({ sort, order }) => {
            changeQuery({ sort, order, page: 1 });
          }}
        />
      </div>

      {/* Tells screen-reader users how many notes the current search or filter found. */}
      <p role="status" className="sr-only">
        {pagination ? resultSummary(pagination.totalItems, query) : ''}
      </p>

      {body}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this note?"
        description={
          <>
            “<span className="font-medium text-ink">{deleteTarget?.title}</span>” will be deleted
            permanently. This cannot be undone.
          </>
        }
        confirmLabel="Delete note"
        busyLabel="Deleting…"
        danger
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          setDeleteTarget(null);
        }}
      />
    </>
  );
}

function resultSummary(total: number, query: DashboardQuery): string {
  const noun = total === 1 ? 'note' : 'notes';
  return isFiltered(query) ? `${String(total)} matching ${noun}` : `${String(total)} ${noun}`;
}

interface EmptyStateProps {
  query: DashboardQuery;
  onChange: (changes: Partial<DashboardQuery>) => void;
}

/** Three different messages: no notes at all, nothing matches the search, or nothing pinned. */
function EmptyState({ query, onChange }: EmptyStateProps) {
  const search = query.search.trim();
  if (search !== '') {
    return (
      <EmptyPanel
        icon={<SearchX aria-hidden="true" className="size-6" />}
        title={`No notes match “${search}”`}
        text={
          query.pinnedOnly
            ? 'Only pinned notes were searched. Try other words or search all notes.'
            : 'Check the spelling or try other words.'
        }
      >
        <Button
          variant="secondary"
          onClick={() => {
            onChange({ search: '', page: 1 });
          }}
        >
          Clear search
        </Button>
      </EmptyPanel>
    );
  }
  if (query.pinnedOnly) {
    return (
      <EmptyPanel
        icon={<Pin aria-hidden="true" className="size-6" />}
        title="No pinned notes"
        text="Pin a note from its card to keep it at the top."
      >
        <Button
          variant="secondary"
          onClick={() => {
            onChange({ pinnedOnly: false, page: 1 });
          }}
        >
          Show all notes
        </Button>
      </EmptyPanel>
    );
  }
  return (
    <EmptyPanel
      icon={<NotebookPen aria-hidden="true" className="size-6" />}
      title="No notes yet"
      text="Write down an idea, a plan or a list. Your notes will appear here."
    >
      <Link to="/notes/new" className={buttonClasses('primary', 'md')}>
        <Plus aria-hidden="true" className="size-4" />
        Create your first note
      </Link>
    </EmptyPanel>
  );
}

interface EmptyPanelProps {
  icon: ReactNode;
  title: string;
  text: string;
  children: ReactNode;
}

function EmptyPanel({ icon, title, text, children }: EmptyPanelProps) {
  return (
    <section
      aria-label={title}
      className="mt-8 flex animate-fade-in flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface px-6 py-16 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent">
        {icon}
      </span>
      <h2 className="mt-4 font-serif text-xl font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">{text}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}
