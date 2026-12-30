import type { ReactElement } from 'react';
import { FileQuestionMark, Plus, RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { toApiError } from '../api/client';
import type { ApiError } from '../api/client';
import { notesApi } from '../api/notes';
import type { Note } from '../api/notes';
import { EditorSkeleton } from '../components/editor/EditorSkeleton';
import { NoteEditor } from '../components/editor/NoteEditor';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { buttonClasses } from '../components/ui/button-classes';
import { useAuth } from '../context/auth';

/** Largest id the database can hold (UNSIGNED INT). */
const MAX_NOTE_ID = 4_294_967_295;

function parseNoteId(value: string): number | null {
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return id >= 1 && id <= MAX_NOTE_ID ? id : null;
}

/**
 * /notes/new and /notes/:id. This file and the TipTap editor are loaded only when one
 * of these pages is opened, so the dashboard and login pages stay small and fast.
 */
export function NoteEditorPage(): ReactElement | null {
  const { id } = useParams();
  const { user } = useAuth();
  if (!user) {
    // ProtectedRoute only renders this page for a logged-in user.
    return null;
  }
  if (id === undefined) {
    return <NoteEditor note={null} userId={user.id} />;
  }
  // The key gives each note its own editor, so nothing carries over between notes.
  return <ExistingNote key={id} rawId={id} userId={user.id} />;
}

type LoadResult =
  { attempt: number; note: Note; error: null } | { attempt: number; note: null; error: ApiError };

function ExistingNote({ rawId, userId }: { rawId: string; userId: number }) {
  const noteId = parseNoteId(rawId);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);

  useEffect(() => {
    if (noteId === null) {
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    notesApi.get(noteId, controller.signal).then(
      (note) => {
        if (active) {
          setResult({ attempt, note, error: null });
        }
      },
      (error: unknown) => {
        if (active) {
          setResult({ attempt, note: null, error: toApiError(error) });
        }
      },
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [noteId, attempt]);

  if (noteId === null) {
    return <NoteNotFound />;
  }
  if (result?.attempt !== attempt) {
    return <EditorSkeleton />;
  }
  if (result.note) {
    return <NoteEditor note={result.note} userId={userId} />;
  }
  if (result.error.status === 404 || result.error.status === 400) {
    return <NoteNotFound />;
  }
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-start gap-4">
      <title>Note · Notes</title>
      <Alert tone="error" title="We couldn’t open this note" className="w-full">
        {result.error.message}
      </Alert>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            setAttempt((count) => count + 1);
          }}
        >
          <RotateCw aria-hidden="true" className="size-4" />
          Try again
        </Button>
        <Link to="/" className={buttonClasses('ghost', 'md')}>
          Back to my notes
        </Link>
      </div>
    </div>
  );
}

/** A missing note, someone else's note (the server answers 404 for both) or a bad link. */
function NoteNotFound() {
  return (
    <section className="mx-auto flex max-w-md animate-fade-in flex-col items-center py-12 text-center">
      <title>Note not found · Notes</title>
      <span className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent">
        <FileQuestionMark aria-hidden="true" className="size-7" />
      </span>
      <h1 className="mt-5 font-serif text-2xl font-semibold text-ink">
        We couldn’t find that note
      </h1>
      <p className="mt-2 text-ink-muted">
        It may have been deleted, or the link may be wrong. Your other notes are safe.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Link to="/" className={buttonClasses('primary', 'md')}>
          Back to my notes
        </Link>
        <Link to="/notes/new" className={buttonClasses('secondary', 'md')}>
          <Plus aria-hidden="true" className="size-4" />
          New note
        </Link>
      </div>
    </section>
  );
}
