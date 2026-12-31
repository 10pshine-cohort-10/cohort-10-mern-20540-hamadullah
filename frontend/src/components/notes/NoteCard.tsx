import type { ReactElement } from 'react';
import { Pin, PinOff, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import type { NoteSummary } from '../../api/notes';
import { cn } from '../../lib/cn';
import { formatDateTime, formatRelativeTime } from '../../lib/time';
import { Skeleton } from '../ui/Skeleton';
import { Spinner } from '../ui/Spinner';

interface NoteCardProps {
  note: NoteSummary;
  pinBusy: boolean;
  onTogglePin: (note: NoteSummary) => void;
  onDelete: (note: NoteSummary) => void;
}

const iconButton =
  'relative z-10 flex size-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink disabled:opacity-60';

/**
 * One note in the grid. The whole card opens the note (the title link is stretched
 * over it), while the pin and delete buttons sit above that link.
 */
export function NoteCard({ note, pinBusy, onTogglePin, onDelete }: NoteCardProps): ReactElement {
  return (
    <article
      className={cn(
        'group relative flex h-full flex-col rounded-[var(--radius-card)] border bg-surface p-5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform] duration-150',
        'focus-within:border-accent hover:-translate-y-0.5 hover:border-line-strong motion-reduce:hover:translate-y-0',
        note.isPinned ? 'border-accent/40' : 'border-line',
      )}
    >
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 font-serif text-lg leading-snug font-semibold text-ink">
          <Link
            to={`/notes/${note.id}`}
            className="line-clamp-2 break-words outline-none after:absolute after:inset-0 after:rounded-[var(--radius-card)] after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
          >
            {note.title}
          </Link>
        </h2>
        {note.isPinned && (
          <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
            <Pin aria-hidden="true" className="size-3" />
            Pinned
          </span>
        )}
      </div>

      <p
        className={cn(
          'mt-2 line-clamp-4 flex-1 text-sm leading-relaxed break-words',
          note.excerpt ? 'text-ink-muted' : 'text-ink-muted/70 italic',
        )}
      >
        {note.excerpt || 'No content yet'}
      </p>

      <div className="mt-4 flex items-center gap-1 border-t border-line pt-3">
        <p className="mr-auto text-xs text-ink-muted">
          Edited{' '}
          <time dateTime={note.updatedAt} title={formatDateTime(note.updatedAt)}>
            {formatRelativeTime(note.updatedAt)}
          </time>
        </p>
        <button
          type="button"
          className={cn(iconButton, note.isPinned && 'text-accent')}
          aria-label={note.isPinned ? `Unpin “${note.title}”` : `Pin “${note.title}”`}
          aria-pressed={note.isPinned}
          title={note.isPinned ? 'Unpin' : 'Pin to the top'}
          disabled={pinBusy}
          onClick={() => {
            onTogglePin(note);
          }}
        >
          {pinBusy ? (
            <Spinner />
          ) : note.isPinned ? (
            <PinOff aria-hidden="true" className="size-4" />
          ) : (
            <Pin aria-hidden="true" className="size-4" />
          )}
        </button>
        <button
          type="button"
          className={cn(iconButton, 'hover:bg-danger-soft hover:text-danger')}
          aria-label={`Delete “${note.title}”`}
          title="Delete"
          onClick={() => {
            onDelete(note);
          }}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      </div>
    </article>
  );
}

/** A placeholder card with the same size as a real one. */
export function NoteCardSkeleton(): ReactElement {
  return (
    <div className="flex h-full flex-col rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="mt-4 h-3.5 w-full" />
      <Skeleton className="mt-2 h-3.5 w-11/12" />
      <Skeleton className="mt-2 h-3.5 w-3/5" />
      <div className="mt-6 flex items-center border-t border-line pt-3">
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  );
}
