import { EditorContent, useEditor } from '@tiptap/react';
import { Save } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { useBlocker, useNavigate } from 'react-router';
import { toApiError } from '../../api/client';
import { NOTE_CONTENT_MAX_LENGTH, NOTE_TITLE_MAX_LENGTH, notesApi } from '../../api/notes';
import type { Note } from '../../api/notes';
import { useToast } from '../../context/toast';
import { useReportUnsavedChanges } from '../../context/unsaved-changes';
import { clearDraft, readDraft, saveDraft } from '../../lib/drafts';
import type { Draft } from '../../lib/drafts';
import { cn } from '../../lib/cn';
import { formatDateTime, formatRelativeTime } from '../../lib/time';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EditorToolbar } from './EditorToolbar';
import { createEditorExtensions } from './extensions';
import { LinkDialog } from './LinkDialog';

/** How long after the last change the backup copy is written. */
export const DRAFT_SAVE_DELAY_MS = 500;

/** Height of the sticky page header (h-16 in AppLayout). */
const PAGE_HEADER_HEIGHT_PX = 64;
/** Space kept between the sticky bars and the line being typed. */
const CARET_GAP_PX = 16;

const EDITOR_ATTRIBUTES = {
  id: 'note-content',
  role: 'textbox',
  'aria-multiline': 'true',
  'aria-label': 'Note content',
  class: 'note-content min-h-[45vh] px-4 py-4 outline-none sm:px-6',
};

interface NoteEditorProps {
  /** The saved note, or null when creating a new one. */
  note: Note | null;
  userId: number;
}

interface Latest {
  title: string;
  html: string;
  dirty: boolean;
}

/**
 * Creates or edits one note.
 *
 * - Unsaved changes are protected: leaving through a link, Cancel or the Back button asks
 *   first, and refreshing or closing the tab shows the browser's own warning.
 * - A backup copy of unsaved text is kept in sessionStorage. If the session expires, the
 *   app goes to the login page and this copy is restored after logging in again.
 */
export function NoteEditor({ note, userId }: NoteEditorProps): ReactElement {
  const navigate = useNavigate();
  const { notify } = useToast();
  const draftKey = note ? note.id : 'new';
  const titleId = useId();
  const titleErrorId = useId();

  // Read the backup once, when the editor opens.
  const [initial] = useState(() => {
    const draft = readDraft(userId, draftKey);
    return {
      draft,
      title: draft?.title ?? note?.title ?? '',
      content: draft?.content ?? note?.content ?? '',
    };
  });
  const [extensions] = useState(() => createEditorExtensions('Start writing…'));

  const [title, setTitle] = useState(initial.title);
  const [restoredDraft, setRestoredDraft] = useState<Draft | null>(initial.draft);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | undefined>();
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const toolbarBarRef = useRef<HTMLDivElement>(null);

  const editor = useEditor({
    extensions,
    content: initial.content,
    immediatelyRender: true,
    // The toolbar subscribes to the state it needs; the page itself only re-renders on edits.
    shouldRerenderOnTransaction: false,
    editorProps: { attributes: EDITOR_ATTRIBUTES },
    onUpdate: ({ editor: current }) => {
      setHtml(current.getHTML());
      setSaveError(null);
    },
  });

  // When typing moves the cursor, the editor scrolls it into view. Tell it how much of the
  // top of the window is covered by the sticky header and toolbar, so the line being typed
  // never ends up underneath them. The toolbar can change height (it wraps on narrow screens).
  useEffect(() => {
    const bar = toolbarBarRef.current;
    if (!bar) {
      return undefined;
    }
    const update = () => {
      const top = PAGE_HEADER_HEIGHT_PX + bar.offsetHeight + CARET_GAP_PX;
      const margins = { top, bottom: CARET_GAP_PX, left: 0, right: 0 };
      editor.setOptions({
        editorProps: {
          attributes: EDITOR_ATTRIBUTES,
          scrollThreshold: margins,
          scrollMargin: margins,
        },
      });
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => {
      observer.disconnect();
    };
  }, [editor]);

  // "Saved" is compared with the text as the editor formats it, so opening a note is not a change.
  const [baseline, setBaseline] = useState(() => ({
    title: initial.title,
    html: editor.getHTML(),
  }));
  const [html, setHtml] = useState(baseline.html);
  // A restored backup is unsaved work, even if it happens to match the saved note.
  const dirty = restoredDraft !== null || title !== baseline.title || html !== baseline.html;

  // Tells the account menu, so logging out asks before deleting this work.
  useReportUnsavedChanges(dirty);

  // Event handlers and cleanups read these, so they always see the latest values.
  const latestRef = useRef<Latest>({ title, html, dirty });
  /** True once the note was saved or the changes were discarded on purpose. */
  const finishedRef = useRef(false);
  const savingRef = useRef(false);
  /** False once this editor has closed, so a save that finishes later changes nothing. */
  const openRef = useRef(true);
  useEffect(() => {
    latestRef.current = { title, html, dirty };
  });
  useEffect(() => {
    openRef.current = true;
    return () => {
      openRef.current = false;
    };
  }, []);

  // While saving, the title and text are read-only: anything typed then would not be in
  // the saved note and would be lost when the page closes. They unlock if saving fails.
  useEffect(() => {
    // false: locking is not an edit, so it must not clear the save error.
    editor.setEditable(!saving, false);
  }, [editor, saving]);

  // Keep the backup copy up to date while there are unsaved changes.
  useEffect(() => {
    if (!dirty) {
      clearDraft(userId, draftKey);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      // The note may have been saved (or the changes discarded) while this timer waited.
      if (!finishedRef.current) {
        saveDraft(userId, draftKey, { title, content: html });
      }
    }, DRAFT_SAVE_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [dirty, title, html, userId, draftKey]);

  // When the editor closes for any other reason (e.g. the session expired), write the
  // backup straight away, so the last half second of typing is not lost.
  useEffect(() => {
    const latest = latestRef;
    const finished = finishedRef;
    return () => {
      if (!finished.current && latest.current.dirty) {
        saveDraft(userId, draftKey, { title: latest.current.title, content: latest.current.html });
      }
    };
  }, [userId, draftKey]);

  // Refresh or closing the tab: the browser shows its own "Leave site?" question.
  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => {
      if (finishedRef.current) {
        return;
      }
      saveDraft(userId, draftKey, {
        title: latestRef.current.title,
        content: latestRef.current.html,
      });
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, userId, draftKey]);

  // Links, Cancel and the Back button inside the app: ask before leaving unsaved changes.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      latestRef.current.dirty &&
      !finishedRef.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  const save = async () => {
    // A second click, or Ctrl+S while saving, must not create the note twice.
    if (savingRef.current) {
      return;
    }
    const cleanTitle = title.trim();
    if (cleanTitle === '') {
      setTitleError('Give your note a title.');
      titleRef.current?.focus();
      return;
    }
    const content = editor.isEmpty ? '' : editor.getHTML();
    if (content.length > NOTE_CONTENT_MAX_LENGTH) {
      setSaveError('This note is too long to save. Please shorten it and try again.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      if (note) {
        await notesApi.update(note.id, { title: cleanTitle, content });
      } else {
        await notesApi.create({ title: cleanTitle, content });
      }
      if (!openRef.current) {
        // The user left (or another account took over) while saving. Do not clear a
        // backup that a newer editor may have written, and do not navigate.
        return;
      }
      finishedRef.current = true;
      clearDraft(userId, draftKey);
      notify(note ? 'Changes saved.' : 'Note created.');
      void navigate('/');
    } catch (error) {
      if (!openRef.current) {
        return;
      }
      const apiError = toApiError(error);
      // 401: the session expired. The app is already going to the login page, and the
      // backup copy is written as the editor closes. Every other error keeps the text here.
      if (apiError.status !== 401) {
        const titleProblem = apiError.details.find((detail) => detail.field === 'title');
        if (titleProblem) {
          setTitleError(titleProblem.message);
        }
        setSaveError(
          apiError.status === 404
            ? 'This note was deleted somewhere else, so it cannot be saved. Copy your text if you need it.'
            : apiError.message,
        );
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const discardDraft = () => {
    editor.commands.setContent(note?.content ?? '', { emitUpdate: false });
    const savedHtml = editor.getHTML();
    const savedTitle = note?.title ?? '';
    setTitle(savedTitle);
    setHtml(savedHtml);
    setBaseline({ title: savedTitle, html: savedHtml });
    setRestoredDraft(null);
    clearDraft(userId, draftKey);
  };

  // Ctrl+S saves and Ctrl+K adds a link, wherever the focus is on this page.
  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || blocker.state === 'blocked') {
      return;
    }
    const key = event.key.toLowerCase();
    // Ctrl+Shift+S is strikethrough, not save.
    if (key === 's' && !event.shiftKey && !linkDialogOpen) {
      event.preventDefault();
      void save();
    } else if (key === 'k' && editor.isFocused && !saving) {
      event.preventDefault();
      setLinkDialogOpen(true);
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      handleShortcut(event);
    };
    window.addEventListener('keydown', listener);
    return () => {
      window.removeEventListener('keydown', listener);
    };
  }, []);

  const status = saving
    ? 'Saving…'
    : dirty
      ? 'Unsaved changes'
      : note
        ? `Saved ${formatRelativeTime(note.updatedAt)}`
        : 'New note';

  return (
    <div className="mx-auto max-w-3xl">
      <title>{`${note ? 'Edit note' : 'New note'} · Notes`}</title>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          aria-live="polite"
          className={cn('flex items-center gap-2 text-sm', dirty ? 'text-ink' : 'text-ink-muted')}
        >
          <span
            aria-hidden="true"
            className={cn('size-2 rounded-full', dirty ? 'bg-accent' : 'bg-line-strong')}
          />
          {status}
        </p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              void navigate('/');
            }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="note-form"
            loading={saving}
            loadingText="Saving…"
            aria-keyshortcuts="Control+S Meta+S"
            title="Save (Ctrl+S)"
          >
            <Save aria-hidden="true" className="size-4" />
            Save
          </Button>
        </div>
      </div>

      {restoredDraft && (
        <Alert tone="info" title="We restored your unsaved changes" className="mt-6">
          They were kept in this tab on {formatDateTime(restoredDraft.savedAt)}. Save to keep them,
          or{' '}
          <button
            type="button"
            disabled={saving}
            onClick={discardDraft}
            className="font-medium text-accent underline underline-offset-2 hover:text-accent-hover"
          >
            discard them
          </button>
          {note ? ' to go back to the saved note.' : '.'}
        </Alert>
      )}

      {saveError && (
        <Alert tone="error" title="Your note was not saved" className="mt-6">
          {saveError} Your text is still here.
        </Alert>
      )}

      <form
        id="note-form"
        noValidate
        aria-busy={saving}
        className="mt-6"
        onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
          event.preventDefault();
          void save();
        }}
      >
        <label htmlFor={titleId} className="sr-only">
          Title
        </label>
        <input
          id={titleId}
          ref={titleRef}
          value={title}
          readOnly={saving}
          maxLength={NOTE_TITLE_MAX_LENGTH}
          placeholder="Untitled note"
          autoComplete="off"
          aria-invalid={titleError ? true : undefined}
          aria-describedby={titleError ? titleErrorId : undefined}
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleError(undefined);
            setSaveError(null);
          }}
          onKeyDown={(event) => {
            // Enter moves on to the text instead of saving.
            if (event.key === 'Enter') {
              event.preventDefault();
              editor.commands.focus('start');
            }
          }}
          className="w-full rounded-md bg-transparent font-serif text-3xl font-semibold tracking-tight text-ink placeholder:text-ink-muted/60 focus-visible:outline-none sm:text-4xl"
        />
        {titleError && (
          <p id={titleErrorId} className="mt-1 text-sm text-danger">
            {titleError}
          </p>
        )}

        {/* No overflow-hidden on this card: it would make the card the toolbar's scroll box,
            so "sticky top-16" would push the toolbar 64px down inside the card and over the
            text. The toolbar rounds its own top corners instead. */}
        <div
          className={cn(
            'mt-5 rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] transition-colors focus-within:border-accent',
            // Dimmed while saving, to show the text cannot be changed right now.
            saving && 'opacity-70',
          )}
        >
          <div
            ref={toolbarBarRef}
            data-testid="editor-toolbar-bar"
            className="sticky top-16 z-10 rounded-t-[calc(var(--radius-card)-1px)] border-b border-line bg-surface/95 p-2 backdrop-blur"
          >
            <EditorToolbar
              editor={editor}
              readOnly={saving}
              onLinkClick={() => {
                setLinkDialogOpen(true);
              }}
            />
          </div>
          <EditorContent editor={editor} />
        </div>
      </form>

      {linkDialogOpen && (
        <LinkDialog
          editor={editor}
          onClose={() => {
            setLinkDialogOpen(false);
          }}
        />
      )}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Discard unsaved changes?"
        description="You have changes that are not saved yet. If you leave now, they will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        danger
        onConfirm={() => {
          finishedRef.current = true;
          clearDraft(userId, draftKey);
          if (blocker.state === 'blocked') {
            blocker.proceed();
          }
        }}
        onCancel={() => {
          if (blocker.state === 'blocked') {
            blocker.reset();
          }
        }}
      />
    </div>
  );
}
