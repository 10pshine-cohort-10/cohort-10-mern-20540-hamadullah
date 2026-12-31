import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Note } from '../api/notes';
import { DRAFT_SAVE_DELAY_MS, NoteEditor } from '../components/editor/NoteEditor';
import { UnsavedChangesProvider } from '../context/UnsavedChangesProvider';
import { readDraft, saveDraft, setDraftOwner } from '../lib/drafts';
import { deferred, errorReply, testUser, userReply } from '../test/fake-api';
import type { FakeReply, FakeRoutes } from '../test/fake-api';
import { renderApp } from '../test/render';
import { NoteEditorRoute } from './NoteEditorRoute';

const savedNote: Note = {
  id: 5,
  title: 'Trip plan',
  content: '<h2>Day one</h2><p>Visit the <a href="https://example.com">museum</a>.</p>',
  isPinned: false,
  createdAt: '2026-01-02T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
};

function noteReply(note: Note = savedNote, status = 200): FakeReply {
  return { status, body: { success: true, data: { note } } };
}

function location() {
  return screen.getByTestId('location').textContent;
}

function contentBox() {
  return screen.findByRole('textbox', { name: 'Note content' });
}

function openEditor(route: string, api: FakeRoutes = {}) {
  return renderApp({ route, api: { 'GET /auth/me': userReply(), ...api } });
}

describe('Note editor', () => {
  // The editor is loaded on demand. Load it once up front, so the first test does not
  // spend its waiting time on importing TipTap.
  beforeAll(async () => {
    await import('./NoteEditorPage');
  });

  it('creates a note and returns to the dashboard', async () => {
    const { user, api } = openEditor('/notes/new', { 'POST /notes': noteReply(savedNote, 201) });

    const content = await contentBox();
    await user.type(screen.getByRole('textbox', { name: 'Title' }), '  Groceries  ');
    await user.click(content);
    await user.type(content, 'Milk and bread');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Note created.')).toBeInTheDocument();
    await waitFor(() => {
      expect(location()).toBe('/');
    });
    expect(api.requests.find((request) => request.method === 'POST')?.body).toEqual({
      title: 'Groceries',
      content: '<p>Milk and bread</p>',
    });
    // The backup copy is removed once the note is saved.
    expect(readDraft(testUser.id, 'new')).toBeNull();
  });

  it('sends empty content for an empty editor', async () => {
    const { user, api } = openEditor('/notes/new', { 'POST /notes': noteReply(savedNote, 201) });

    await contentBox();
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Just a title{Enter}');
    // Enter in the title moves to the text (on the next frame) instead of saving.
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Note content' })).toHaveFocus();
    });
    expect(api.requests.some((request) => request.method === 'POST')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByText('Note created.');
    expect(api.requests.find((request) => request.method === 'POST')?.body).toEqual({
      title: 'Just a title',
      content: '',
    });
  });

  it('asks for a title before saving', async () => {
    const { user, api } = openEditor('/notes/new');

    await user.type(await contentBox(), 'Text without a title');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const title = screen.getByRole('textbox', { name: 'Title' });
    expect(screen.getByText('Give your note a title.')).toBeInTheDocument();
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(title).toHaveFocus();
    expect(api.requests.some((request) => request.method === 'POST')).toBe(false);
  });

  it('opens a saved note and saves the changes with Ctrl+S', async () => {
    const { user, api } = openEditor('/notes/5', {
      'GET /notes/5': noteReply(),
      'PATCH /notes/5': noteReply(),
    });

    const content = await contentBox();
    const title = screen.getByRole('textbox', { name: 'Title' });
    expect(title).toHaveValue('Trip plan');
    expect(within(content).getByRole('heading', { name: 'Day one' })).toBeInTheDocument();
    expect(within(content).getByRole('link', { name: 'museum' })).toHaveAttribute(
      'href',
      'https://example.com',
    );
    // Opening a note is not a change.
    expect(screen.getByText(/^Saved /)).toBeInTheDocument();

    await user.clear(title);
    await user.type(title, 'Trip plan v2');
    await user.keyboard('{Control>}s{/Control}');

    expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
    await waitFor(() => {
      expect(location()).toBe('/');
    });
    expect(api.requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      title: 'Trip plan v2',
      content:
        '<h2>Day one</h2><p>Visit the <a target="_blank" rel="noopener noreferrer nofollow" href="https://example.com">museum</a>.</p>',
    });
  });

  it('saves only once, however many times Save is pressed', async () => {
    const reply = deferred<FakeReply>();
    const { user, api } = openEditor('/notes/new', { 'POST /notes': () => reply.promise });

    await contentBox();
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Once');
    const saveButton = screen.getByRole('button', { name: 'Save' });
    await user.click(saveButton);
    expect(screen.getByRole('button', { name: /Saving/ })).toBeDisabled();
    await user.keyboard('{Control>}s{/Control}');
    fireEvent.submit(screen.getByRole('button', { name: /Saving/ }));

    await act(async () => {
      reply.resolve(noteReply(savedNote, 201));
      await reply.promise;
    });
    await screen.findByText('Note created.');
    expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(1);
  });

  it('keeps my text on screen when saving fails', async () => {
    const { user } = openEditor('/notes/new', { 'POST /notes': 'network-error' });

    const content = await contentBox();
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Important');
    await user.type(content, 'Do not lose this');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Your note was not saved');
    expect(alert).toHaveTextContent('could not reach the server');
    expect(location()).toBe('/notes/new');
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Important');
    expect(content).toHaveTextContent('Do not lose this');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('makes the title and text read-only while saving, and editable again if saving fails', async () => {
    const reply = deferred<FakeReply>();
    const { user } = openEditor('/notes/new', { 'POST /notes': () => reply.promise });

    const content = await contentBox();
    const title = screen.getByRole('textbox', { name: 'Title' });
    await user.type(title, 'Plan');
    await user.type(content, 'First line');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Saving…', { selector: 'p' })).toBeInTheDocument();
    expect(title).toHaveAttribute('readonly');
    expect(content).toHaveAttribute('contenteditable', 'false');
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-disabled', 'true');
    // Typed while saving: it would not be in the saved note, so it is not accepted.
    await user.type(title, ' typed late');
    expect(title).toHaveValue('Plan');

    await act(async () => {
      reply.resolve(errorReply(500, 'INTERNAL_ERROR', 'Something went wrong.'));
      await reply.promise;
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Your note was not saved');
    expect(title).not.toHaveAttribute('readonly');
    expect(content).toHaveAttribute('contenteditable', 'true');
    expect(title).toHaveValue('Plan');
    expect(content).toHaveTextContent('First line');
    await user.type(title, '!');
    expect(title).toHaveValue('Plan!');
    // The error stays until the next edit, which the line above was.
    expect(screen.queryByText('Your note was not saved')).not.toBeInTheDocument();
  });

  it('applies strikethrough with Ctrl+Shift+S instead of saving', async () => {
    const { user, api } = openEditor('/notes/new', { 'POST /notes': noteReply(savedNote, 201) });

    const content = await contentBox();
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Title');
    await user.type(content, 'Struck');
    await user.keyboard('{Control>}a{/Control}');
    await user.keyboard('{Control>}{Shift>}s{/Shift}{/Control}');

    expect(content.querySelector('s')).toHaveTextContent('Struck');
    expect(api.requests.some((request) => request.method === 'POST')).toBe(false);
    expect(location()).toBe('/notes/new');
  });

  it('leaves a newer editor alone when a save from a closed editor finishes late', async () => {
    const reply = deferred<FakeReply>();
    const { user, router } = openEditor('/notes/new', { 'POST /notes': () => reply.promise });

    await contentBox();
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'First try');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    // While it saves, leave and throw the changes away, then start a new note.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => {
      expect(location()).toBe('/');
    });
    await act(async () => {
      await router.navigate('/notes/new');
    });
    await user.type(await contentBox(), 'Second try');
    await waitFor(() => {
      expect(readDraft(testUser.id, 'new')?.content).toBe('<p>Second try</p>');
    });

    await act(async () => {
      reply.resolve(noteReply(savedNote, 201));
      await reply.promise;
    });
    // The new editor keeps its backup and stays open.
    expect(readDraft(testUser.id, 'new')?.content).toBe('<p>Second try</p>');
    expect(location()).toBe('/notes/new');
    expect(screen.getByRole('textbox', { name: 'Note content' })).toHaveTextContent('Second try');
  });

  it('explains when the note was deleted elsewhere before saving', async () => {
    const { user } = openEditor('/notes/5', {
      'GET /notes/5': noteReply(),
      'PATCH /notes/5': errorReply(404, 'NOT_FOUND', 'Note not found.'),
    });

    await contentBox();
    await user.type(screen.getByRole('textbox', { name: 'Title' }), '!');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('deleted somewhere else');
  });

  it('shows which formatting is on and produces only allowed HTML', async () => {
    const { user } = openEditor('/notes/new');
    const content = await contentBox();
    await user.type(content, 'Hello');
    await user.keyboard('{Control>}a{/Control}');

    for (const name of ['Bold', 'Italic', 'Underline', 'Strikethrough']) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAttribute('aria-pressed', 'false');
      await user.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'true');
    }
    expect(content.innerHTML).toBe('<p><strong><em><s><u>Hello</u></s></em></strong></p>');
  });

  it('turns the line with the cursor into headings, lists, quotes and code', async () => {
    const { user } = openEditor('/notes/new');
    const content = await contentBox();
    // After typing, the cursor sits inside the line.
    await user.type(content, 'Hello');

    await user.click(screen.getByRole('button', { name: 'Heading 2' }));
    expect(screen.getByRole('button', { name: 'Heading 2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Heading 1' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(content.querySelector('h2')).toHaveTextContent('Hello');
    await user.click(screen.getByRole('button', { name: 'Heading 2' }));
    expect(content.querySelector('h2')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Bulleted list' }));
    expect(content.querySelector('ul > li')).toHaveTextContent('Hello');
    expect(screen.getByRole('button', { name: 'Bulleted list' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Numbered list' }));
    expect(content.querySelector('ol > li')).toHaveTextContent('Hello');
    expect(content.querySelector('ul')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Numbered list' }));

    await user.click(screen.getByRole('button', { name: 'Quote' }));
    expect(content.querySelector('blockquote')).toHaveTextContent('Hello');
    expect(screen.getByRole('button', { name: 'Quote' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Quote' }));

    await user.click(screen.getByRole('button', { name: 'Code block' }));
    expect(content.querySelector('pre > code')).toHaveTextContent('Hello');
    expect(screen.getByRole('button', { name: 'Code block' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Code block' }));

    await user.click(screen.getByRole('button', { name: 'Inline code' }));
    expect(screen.getByRole('button', { name: 'Inline code' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Divider' }));
    expect(content.querySelector('hr')).not.toBeNull();
  });

  it('supports the keyboard shortcuts for formatting, undo and redo', async () => {
    const { user } = openEditor('/notes/new');
    const content = await contentBox();
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo).toHaveAttribute('aria-disabled', 'true');

    await user.type(content, 'Hello');
    await user.keyboard('{Control>}a{/Control}');
    await user.keyboard('{Control>}b{/Control}');
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Control>}i{/Control}');
    expect(screen.getByRole('button', { name: 'Italic' })).toHaveAttribute('aria-pressed', 'true');
    expect(content.innerHTML).toBe('<p><strong><em>Hello</em></strong></p>');

    expect(undo).not.toHaveAttribute('aria-disabled');
    await user.click(undo);
    expect(content.innerHTML).toBe('<p><strong>Hello</strong></p>');
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(content.innerHTML).toBe('<p><strong><em>Hello</em></strong></p>');
  });

  it('keeps the toolbar sticky against the window, not inside a clipping parent', async () => {
    openEditor('/notes/new');
    await contentBox();

    const bar = screen.getByTestId('editor-toolbar-bar');
    expect(bar).toHaveClass('sticky', 'top-16');
    // An ancestor with overflow hidden/auto/scroll/clip becomes the sticky element's scroll
    // box: "top-16" is then measured inside the card and the toolbar covers the text.
    // (jsdom has no layout, so this checks the cause rather than the pixels.)
    for (let parent = bar.parentElement; parent; parent = parent.parentElement) {
      const clipping = [...parent.classList].filter((name) =>
        /^(\w+:)*overflow(-[xy])?-(hidden|auto|scroll|clip)$/.test(name),
      );
      expect(clipping).toEqual([]);
    }
    // The card keeps its rounded look because the bar rounds its own top corners.
    expect(bar.className).toMatch(/rounded-t-/);
  });

  it('is one Tab stop, with arrow keys moving between toolbar buttons', async () => {
    const { user } = openEditor('/notes/new');
    await contentBox();
    const toolbar = screen.getByRole('toolbar', { name: 'Formatting' });
    const buttons = within(toolbar).getAllByRole('button');
    expect(buttons.filter((button) => button.tabIndex === 0)).toHaveLength(1);

    buttons[0].focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Italic' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Redo' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('button', { name: 'Redo' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Redo' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Control+B',
    );
  });

  it('adds only safe links, and can edit and remove them', async () => {
    const { user } = openEditor('/notes/new');
    const content = await contentBox();
    await user.type(content, 'Docs');
    await user.keyboard('{Control>}a{/Control}');

    await user.click(screen.getByRole('button', { name: 'Link' }));
    let dialog = screen.getByRole('dialog', { name: 'Add link' });
    const address = within(dialog).getByRole('textbox', { name: 'Link address' });
    expect(address).toHaveFocus();
    await user.type(address, 'javascript:alert(1)');
    await user.click(within(dialog).getByRole('button', { name: 'Save link' }));
    expect(within(dialog).getByText(/Enter a web address/)).toBeInTheDocument();
    expect(content.querySelector('a')).toBeNull();

    await user.clear(address);
    await user.type(address, 'example.com{Enter}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const link = content.querySelector('a');
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow');
    expect(screen.getByRole('button', { name: 'Link' })).toHaveAttribute('aria-pressed', 'true');

    // Ctrl+K inside the link opens it for editing.
    await user.keyboard('{Control>}k{/Control}');
    dialog = screen.getByRole('dialog', { name: 'Edit link' });
    expect(within(dialog).getByRole('textbox', { name: 'Link address' })).toHaveValue(
      'https://example.com',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Remove link' }));
    expect(content.querySelector('a')).toBeNull();
    expect(content).toHaveTextContent('Docs');
  });

  it('inserts the address as the link text when nothing is selected', async () => {
    const { user } = openEditor('/notes/new');
    const content = await contentBox();
    await user.click(content);
    await user.click(screen.getByRole('button', { name: 'Link' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Link address' }),
      'ada@example.com{Enter}',
    );

    expect(content.querySelector('a')).toHaveAttribute('href', 'mailto:ada@example.com');
    expect(content).toHaveTextContent('mailto:ada@example.com');
  });

  it('closes the link dialog with Cancel or Escape without changing anything', async () => {
    const { user } = openEditor('/notes/new');
    const content = await contentBox();
    await user.type(content, 'Plain');

    await user.click(screen.getByRole('button', { name: 'Link' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Add link' })).getByRole('button', {
        name: 'Cancel',
      }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Link' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(content.innerHTML).toBe('<p>Plain</p>');
  });

  it('leaves right away on Cancel when nothing changed', async () => {
    const { user } = openEditor('/notes/5', { 'GET /notes/5': noteReply() });
    await contentBox();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(location()).toBe('/');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('asks before Cancel throws away unsaved changes', async () => {
    const { user } = openEditor('/notes/new');
    await user.type(await contentBox(), 'Half a thought');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    let dialog = screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(location()).toBe('/notes/new');
    expect(screen.getByRole('textbox', { name: 'Note content' })).toHaveTextContent(
      'Half a thought',
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    dialog = screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await user.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    expect(location()).toBe('/');
    expect(readDraft(testUser.id, 'new')).toBeNull();
  });

  it('asks before the Back button or an app link leaves unsaved changes', async () => {
    const { user, router } = openEditor('/');
    await screen.findByRole('heading', { name: 'My notes' });
    await user.click(screen.getByRole('link', { name: 'New note' }));
    await user.type(await contentBox(), 'Unsaved');

    await act(async () => {
      await router.navigate(-1);
    });
    expect(
      screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(location()).toBe('/notes/new');

    await user.click(screen.getByRole('link', { name: 'My notes' }));
    expect(
      screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(location()).toBe('/');
  });

  it('asks the browser to warn on refresh or closing the tab only with unsaved changes', async () => {
    const { user } = openEditor('/notes/new');
    const content = await contentBox();

    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    await user.type(content, 'Typed');
    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
    // The text is also backed up at once, in case the user does leave.
    expect(readDraft(testUser.id, 'new')?.content).toBe('<p>Typed</p>');
  });

  it('keeps my text when the session expires while saving, and restores it after login', async () => {
    let loggedIn = true;
    const { user } = openEditor('/notes/new', {
      'GET /auth/me': () =>
        loggedIn ? userReply() : errorReply(401, 'UNAUTHENTICATED', 'Log in.'),
      'POST /notes': () => {
        loggedIn = false;
        return errorReply(401, 'TOKEN_EXPIRED', 'Your session has expired.');
      },
      'POST /auth/login': () => {
        loggedIn = true;
        return userReply();
      },
    });

    const content = await contentBox();
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Essay');
    await user.type(content, 'Three long paragraphs');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Your session has expired')).toBeInTheDocument();
    expect(location()).toBe('/login');
    expect(screen.getByText(/Your unsaved note is kept in this tab/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Email'), testUser.email);
    await user.type(screen.getByLabelText('Password'), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('We restored your unsaved changes')).toBeInTheDocument();
    expect(location()).toBe('/notes/new');
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Essay');
    expect(screen.getByRole('textbox', { name: 'Note content' })).toHaveTextContent(
      'Three long paragraphs',
    );
  });

  it('lets me discard a restored draft and go back to the saved note', async () => {
    setDraftOwner(testUser.id);
    saveDraft(testUser.id, 5, { title: 'Draft title', content: '<p>Draft text</p>' });
    const { user } = openEditor('/notes/5', { 'GET /notes/5': noteReply() });

    const content = await contentBox();
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Draft title');
    expect(content).toHaveTextContent('Draft text');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'discard them' }));
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Trip plan');
    expect(content).toHaveTextContent('Visit the museum.');
    expect(screen.queryByText('We restored your unsaved changes')).not.toBeInTheDocument();
    expect(readDraft(testUser.id, 5)).toBeNull();

    // Nothing is unsaved any more, so Cancel leaves straight away.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(location()).toBe('/');
  });

  it('asks before logging out deletes unsaved changes, then keeps no draft', async () => {
    const { user } = openEditor('/notes/new', {
      'POST /auth/logout': { status: 200, body: { success: true, data: null } },
    });
    await user.type(await contentBox(), 'Private thoughts');
    await waitFor(() => {
      expect(readDraft(testUser.id, 'new')).not.toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));
    let dialog = screen.getByRole('alertdialog', { name: 'Log out and lose your changes?' });

    // "Keep editing" changes nothing: still logged in, text and backup still there.
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' })).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Note content' })).toHaveTextContent(
      'Private thoughts',
    );
    expect(readDraft(testUser.id, 'new')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));
    dialog = screen.getByRole('alertdialog', { name: 'Log out and lose your changes?' });
    await user.click(within(dialog).getByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('You have been logged out.')).toBeInTheDocument();
    expect(readDraft(testUser.id, 'new')).toBeNull();
    expect(window.sessionStorage.length).toBe(0);
  });

  it('keeps me logged in with my text and backup when logging out fails', async () => {
    const { user, api } = openEditor('/notes/new', { 'POST /auth/logout': 'network-error' });
    const content = await contentBox();
    await user.type(content, 'Keep me');
    await waitFor(() => {
      expect(readDraft(testUser.id, 'new')).not.toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));
    await user.click(screen.getByRole('button', { name: 'Log out' }));

    const dialog = await screen.findByRole('alertdialog', { name: 'You are still logged in' });
    expect(dialog).toHaveTextContent('Nothing was deleted.');
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(content).toHaveTextContent('Keep me');
    expect(readDraft(testUser.id, 'new')?.content).toBe('<p>Keep me</p>');

    // The backup is still kept up to date.
    await user.type(content, ' and this');
    await waitFor(() => {
      expect(readDraft(testUser.id, 'new')?.content).toContain(' and this');
    });

    api.respond('POST /auth/logout', { status: 200, body: { success: true, data: null } });
    await user.click(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText('You have been logged out.')).toBeInTheDocument();
    expect(window.sessionStorage.length).toBe(0);
  });

  it('closes my editor without keeping its text when another account takes over the session', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(7_000_000);
    try {
      const { user, api } = openEditor('/notes/new');
      const content = await contentBox();
      await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Ada secret');
      await user.type(content, 'Only for Ada');
      await waitFor(() => {
        expect(readDraft(testUser.id, 'new')).not.toBeNull();
      });

      // Another tab logged in as someone else; this tab notices when it is used again.
      const grace = { ...testUser, id: 2, name: 'Grace Hopper', email: 'grace@example.com' };
      api.respond('GET /auth/me', userReply(grace));
      now.mockReturnValue(7_000_000 + 60_000);
      await act(async () => {
        window.dispatchEvent(new Event('focus'));
        await Promise.resolve();
      });

      await screen.findByRole('button', { name: 'Account menu for Grace Hopper' });
      await waitFor(() => {
        expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('');
      });
      expect(screen.getByRole('textbox', { name: 'Note content' })).not.toHaveTextContent(
        'Only for Ada',
      );
      expect(screen.queryByText('We restored your unsaved changes')).not.toBeInTheDocument();
      // Ada's backup was removed, and her closing editor did not write it again.
      expect(readDraft(testUser.id, 'new')).toBeNull();
      expect(readDraft(grace.id, 'new')).toBeNull();
    } finally {
      now.mockRestore();
    }
  });

  it('logs out without asking when the editor has no unsaved changes', async () => {
    const { user } = openEditor('/notes/5', {
      'GET /notes/5': noteReply(),
      'POST /auth/logout': { status: 200, body: { success: true, data: null } },
    });
    await contentBox();

    await user.click(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await screen.findByText('You have been logged out.')).toBeInTheDocument();
  });

  it('shows a friendly page for a note that does not exist', async () => {
    openEditor('/notes/99', {
      'GET /notes/99': errorReply(404, 'NOT_FOUND', 'Note not found.'),
    });

    expect(
      await screen.findByRole('heading', { name: 'We couldn’t find that note' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to my notes' })).toHaveAttribute('href', '/');
  });

  it('shows the same page for a link with an invalid id, without asking the server', async () => {
    const { api } = openEditor('/notes/abc');

    expect(
      await screen.findByRole('heading', { name: 'We couldn’t find that note' }),
    ).toBeInTheDocument();
    expect(api.requests.some((request) => request.url.startsWith('/notes/'))).toBe(false);
  });

  it('offers to try again when the note cannot be loaded', async () => {
    let fail = true;
    const { user } = openEditor('/notes/5', {
      'GET /notes/5': () => (fail ? 'network-error' : noteReply()),
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t open this note');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue('Trip plan');
  });

  describe('the backup timer, with a controlled clock', () => {
    // The editor is rendered on its own, on a route that also matches "/", so it stays
    // on screen after Save or Discard navigate away. That gives a backup timer that was
    // already waiting the chance to fire, which is exactly when the old bug wrote the
    // draft back.
    function renderStandaloneEditor(api: FakeRoutes = {}) {
      return renderApp({
        route: '/notes/new',
        api: { 'GET /auth/me': userReply(), ...api },
        fakeTimers: true,
        children: (
          <UnsavedChangesProvider>
            <NoteEditor note={null} userId={testUser.id} />
          </UnsavedChangesProvider>
        ),
      });
    }

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('does not write the draft back when the timer fires after saving', async () => {
      const { user } = renderStandaloneEditor({ 'POST /notes': noteReply(savedNote, 201) });
      await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Saved title');
      // The backup timer is now waiting; nothing is written before it fires.
      expect(readDraft(testUser.id, 'new')).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Save' }));
      // Let the save request and the navigation finish, moving the clock only a few
      // milliseconds: far less than the backup delay, so the backup timer cannot fire yet.
      for (let step = 0; step < 20; step += 1) {
        await act(async () => {
          jest.advanceTimersByTime(1);
          await Promise.resolve();
        });
      }
      expect(screen.getByText('Note created.')).toBeInTheDocument();
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
      // Still on screen, so its timer can still run.
      expect(screen.getByRole('textbox', { name: 'Title' })).toBeInTheDocument();

      act(() => {
        jest.advanceTimersByTime(DRAFT_SAVE_DELAY_MS * 4);
      });
      expect(readDraft(testUser.id, 'new')).toBeNull();
    });

    it('does not write the draft back when the timer fires after discarding', async () => {
      const { user } = renderStandaloneEditor();
      await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Throw away');

      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await user.click(screen.getByRole('button', { name: 'Discard changes' }));
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);

      act(() => {
        jest.advanceTimersByTime(DRAFT_SAVE_DELAY_MS * 4);
      });
      expect(readDraft(testUser.id, 'new')).toBeNull();
    });

    it('still writes the draft when the timer fires while editing', async () => {
      const { user } = renderStandaloneEditor();
      await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Keep me');

      act(() => {
        jest.advanceTimersByTime(DRAFT_SAVE_DELAY_MS - 1);
      });
      expect(readDraft(testUser.id, 'new')).toBeNull();
      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(readDraft(testUser.id, 'new')?.title).toBe('Keep me');
    });
  });
});

describe('Note editor download', () => {
  it('offers to try again when the editor code cannot be downloaded', async () => {
    // React reports the caught error on the console; that is expected here.
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    let attempts = 0;
    const load = () => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(new Error('Failed to fetch dynamically imported module'))
        : Promise.resolve(() => <h1>Editor loaded</h1>);
    };
    try {
      render(<NoteEditorRoute load={load} />);

      expect(await screen.findByRole('alert')).toHaveTextContent('The editor could not be opened');
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('heading', { name: 'Editor loaded' })).toBeInTheDocument();
      expect(attempts).toBe(2);
    } finally {
      consoleError.mockRestore();
    }
  });
});
