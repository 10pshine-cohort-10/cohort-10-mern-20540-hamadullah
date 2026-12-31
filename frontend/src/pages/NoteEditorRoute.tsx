import { RotateCw } from 'lucide-react';
import { Component, lazy, Suspense, useState } from 'react';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { EditorSkeleton } from '../components/editor/EditorSkeleton';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';

type LoadEditor = () => Promise<ComponentType>;

const loadNoteEditorPage: LoadEditor = async () =>
  (await import('./NoteEditorPage')).NoteEditorPage;

function lazyPage(load: LoadEditor) {
  return lazy(async () => ({ default: await load() }));
}

// The editor (and TipTap with it) is a separate download, fetched the first time a note is
// opened. It is kept here, so opening the next note does not show the skeleton again.
let sharedPage = lazyPage(loadNoteEditorPage);

interface BoundaryProps {
  children: ReactNode;
  onRetry: () => void;
}

/** Shows a message with "Try again" instead of the router's error page when the editor fails. */
class EditorLoadBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-start gap-4">
        <Alert tone="error" title="The editor could not be opened" className="w-full">
          Check your connection and try again. Your saved notes are safe. If this keeps happening,
          reload the page.
        </Alert>
        <Button variant="secondary" onClick={this.props.onRetry}>
          <RotateCw aria-hidden="true" className="size-4" />
          Try again
        </Button>
      </div>
    );
  }
}

interface NoteEditorRouteProps {
  /** Tests pass their own loader; the app downloads the real editor. */
  load?: LoadEditor;
}

/** /notes/new and /notes/:id: shows a skeleton while the editor code downloads. */
export function NoteEditorRoute({ load }: NoteEditorRouteProps): ReactElement {
  const [current, setCurrent] = useState(() => ({
    attempt: 0,
    Page: load ? lazyPage(load) : sharedPage,
  }));

  // React remembers a failed download, so "Try again" starts a new one.
  const retry = () => {
    const Page = lazyPage(load ?? loadNoteEditorPage);
    if (!load) {
      sharedPage = Page;
    }
    setCurrent((previous) => ({ attempt: previous.attempt + 1, Page }));
  };

  const { attempt, Page } = current;
  return (
    <EditorLoadBoundary key={attempt} onRetry={retry}>
      <Suspense fallback={<EditorSkeleton />}>
        <Page />
      </Suspense>
    </EditorLoadBoundary>
  );
}
