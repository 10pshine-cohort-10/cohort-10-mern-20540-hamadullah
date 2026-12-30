import type { ReactElement } from 'react';
import { lazy, Suspense } from 'react';
import { EditorSkeleton } from '../components/editor/EditorSkeleton';

// The editor (and TipTap with it) is a separate download, fetched the first time a note is opened.
const NoteEditorPage = lazy(async () => ({
  default: (await import('./NoteEditorPage')).NoteEditorPage,
}));

/** /notes/new and /notes/:id: shows a skeleton while the editor code downloads. */
export function NoteEditorRoute(): ReactElement {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <NoteEditorPage />
    </Suspense>
  );
}
