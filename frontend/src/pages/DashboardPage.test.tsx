import { act, screen, waitFor, within } from '@testing-library/react';
import { deferred, errorReply, noteSummary, notesPageReply, userReply } from '../test/fake-api';
import type { FakeReply, RecordedRequest } from '../test/fake-api';
import { renderApp } from '../test/render';

function location() {
  return screen.getByTestId('location').textContent;
}

function listRequests(requests: RecordedRequest[]) {
  return requests.filter((request) => request.method === 'GET' && request.url === '/notes');
}

/** 13 notes: a full first page of 12 and one note on page 2. */
function twoPages({ params }: RecordedRequest): FakeReply {
  const page = Number(params.page);
  const notes =
    page === 2
      ? [noteSummary(13)]
      : Array.from({ length: 12 }, (_, index) => noteSummary(index + 1));
  return notesPageReply(notes, { page, totalItems: 13 });
}

describe('Dashboard', () => {
  it('shows my notes as cards, asking for the default sort and first page', async () => {
    const { api } = renderApp({
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': notesPageReply([
          noteSummary(1, { title: 'Shopping list', isPinned: true }),
          noteSummary(2, { title: 'Empty note', excerpt: '' }),
        ]),
      },
    });

    expect(await screen.findByRole('link', { name: 'Shopping list' })).toHaveAttribute(
      'href',
      '/notes/1',
    );
    const pinnedCard = screen.getByRole('link', { name: 'Shopping list' }).closest('article');
    expect(pinnedCard).not.toBeNull();
    expect(within(pinnedCard as HTMLElement).getByText('Pinned')).toBeInTheDocument();
    expect(within(pinnedCard as HTMLElement).getByText('Text of note 1')).toBeInTheDocument();
    expect(screen.getByText('No content yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unpin “Shopping list”' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Pin “Empty note”' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText('2 notes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New note' })).toHaveAttribute('href', '/notes/new');

    expect(listRequests(api.requests)[0]?.params).toEqual({
      sort: 'updatedAt',
      order: 'desc',
      page: '1',
      limit: '12',
    });
  });

  it('shows skeletons while the notes load', async () => {
    const reply = deferred<FakeReply>();
    renderApp({ api: { 'GET /auth/me': userReply(), 'GET /notes': () => reply.promise } });

    expect(await screen.findByText('Loading notes…')).toBeInTheDocument();
    await act(async () => {
      reply.resolve(notesPageReply([noteSummary(1)]));
      await reply.promise;
    });
    expect(await screen.findByRole('link', { name: 'Note 1' })).toBeInTheDocument();
    expect(screen.queryByText('Loading notes…')).not.toBeInTheDocument();
  });

  it('reads search, filter, sort and page from the URL, so a refresh keeps them', async () => {
    const { api } = renderApp({
      route: '/?q=milk&filter=pinned&sort=title&order=asc&page=2',
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': notesPageReply([noteSummary(13)], { page: 2, totalItems: 13 }),
      },
    });

    await screen.findByRole('link', { name: 'Note 13' });
    expect(listRequests(api.requests)[0]?.params).toEqual({
      search: 'milk',
      pinned: 'true',
      sort: 'title',
      order: 'asc',
      page: '2',
      limit: '12',
    });
    expect(screen.getByRole('searchbox', { name: 'Search notes' })).toHaveValue('milk');
    expect(screen.getByRole('button', { name: 'Pinned' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveValue('title-asc');
    expect(screen.getByRole('navigation', { name: 'Pages' })).toHaveTextContent('Page 2 of 2');
  });

  it('waits for a pause in typing before searching, and sends one request', async () => {
    const { api, user } = renderApp({
      api: { 'GET /auth/me': userReply(), 'GET /notes': notesPageReply([noteSummary(1)]) },
    });
    await screen.findByRole('link', { name: 'Note 1' });

    await user.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'plan');
    // Typing finished well inside the delay, so nothing has been searched yet.
    expect(location()).toBe('/');

    await waitFor(() => {
      expect(location()).toBe('/?q=plan');
    });
    await waitFor(() => {
      expect(listRequests(api.requests)).toHaveLength(2);
    });
    expect(listRequests(api.requests)[1]?.params.search).toBe('plan');
  });

  it('clears the search with Escape or the clear button', async () => {
    const { user } = renderApp({
      route: '/?q=plan',
      api: { 'GET /auth/me': userReply(), 'GET /notes': notesPageReply([noteSummary(1)]) },
    });
    const searchBox = await screen.findByRole('searchbox', { name: 'Search notes' });

    searchBox.focus();
    await user.keyboard('{Escape}');
    expect(searchBox).toHaveValue('');
    expect(location()).toBe('/');

    await user.type(searchBox, 'x{Enter}');
    expect(location()).toBe('/?q=x');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(location()).toBe('/');
  });

  it('keeps filter, sort and page changes in history so Back undoes them', async () => {
    const { user, router } = renderApp({
      api: { 'GET /auth/me': userReply(), 'GET /notes': twoPages },
    });
    await screen.findByRole('link', { name: 'Note 1' });

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(location()).toBe('/?page=2');
    expect(await screen.findByRole('link', { name: 'Note 13' })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Title A–Z');
    // Changing the sort starts again from page 1.
    expect(location()).toBe('/?sort=title&order=asc');

    await user.click(screen.getByRole('button', { name: 'Pinned' }));
    expect(location()).toBe('/?filter=pinned&sort=title&order=asc');

    await act(async () => {
      await router.navigate(-1);
    });
    expect(location()).toBe('/?sort=title&order=asc');
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');

    await act(async () => {
      await router.navigate(-1);
    });
    expect(location()).toBe('/?page=2');
    expect(await screen.findByRole('link', { name: 'Note 13' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveValue('updatedAt-desc');
  });

  it('replaces the history entry while a search is refined, and Back restores the box', async () => {
    const { user, router } = renderApp({
      api: { 'GET /auth/me': userReply(), 'GET /notes': notesPageReply([noteSummary(1)]) },
    });
    const searchBox = await screen.findByRole('searchbox', { name: 'Search notes' });

    await user.type(searchBox, 'pl{Enter}');
    await user.type(searchBox, 'an{Enter}');
    expect(location()).toBe('/?q=plan');

    await act(async () => {
      await router.navigate(-1);
    });
    // One step back leaves the search, instead of going to "pl".
    expect(location()).toBe('/');
    expect(searchBox).toHaveValue('');
  });

  it('never lets an older, slower search answer replace a newer one', async () => {
    const slowOld = deferred<FakeReply>();
    const { router } = renderApp({
      route: '/?q=old',
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': ({ params }) =>
          params.search === 'old'
            ? slowOld.promise
            : notesPageReply([noteSummary(2, { title: 'Newer result' })]),
      },
    });
    await screen.findByText('Loading notes…');

    await act(async () => {
      await router.navigate('/?q=new');
    });
    expect(await screen.findByRole('link', { name: 'Newer result' })).toBeInTheDocument();

    await act(async () => {
      slowOld.resolve(notesPageReply([noteSummary(1, { title: 'Older result' })]));
      await slowOld.promise;
    });
    expect(screen.queryByRole('link', { name: 'Older result' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Newer result' })).toBeInTheDocument();
  });

  it('pins a note from its card and reloads without flashing skeletons', async () => {
    let pinned = false;
    let heldReload: Promise<FakeReply> | null = null;
    const { api, user } = renderApp({
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': () => heldReload ?? notesPageReply([noteSummary(1, { isPinned: pinned })]),
        'PATCH /notes/1': ({ body }) => {
          pinned = (body as { isPinned: boolean }).isPinned;
          return { status: 200, body: { success: true, data: { note: {} } } };
        },
      },
    });
    const pinButton = await screen.findByRole('button', { name: 'Pin “Note 1”' });

    // The reload after pinning is held back, to check what is shown while it runs.
    const reload = deferred<FakeReply>();
    heldReload = reload.promise;
    await user.click(pinButton);

    expect(await screen.findByText('Note pinned to the top.')).toBeInTheDocument();
    expect(api.requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      isPinned: true,
    });
    await waitFor(() => {
      expect(listRequests(api.requests)).toHaveLength(2);
    });
    expect(screen.getByRole('link', { name: 'Note 1' })).toBeInTheDocument();
    expect(screen.queryByText('Loading notes…')).not.toBeInTheDocument();

    heldReload = null;
    await act(async () => {
      reload.resolve(notesPageReply([noteSummary(1, { isPinned: true })]));
      await reload.promise;
    });
    expect(await screen.findByRole('button', { name: 'Unpin “Note 1”' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Unpin “Note 1”' }));
    expect(await screen.findByText('Note unpinned.')).toBeInTheDocument();
  });

  it('keeps each card busy until its own pin request finishes', async () => {
    const first = deferred<FakeReply>();
    const second = deferred<FakeReply>();
    const ok: FakeReply = { status: 200, body: { success: true, data: { note: {} } } };
    const { user } = renderApp({
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': notesPageReply([noteSummary(1), noteSummary(2)]),
        'PATCH /notes/1': () => first.promise,
        'PATCH /notes/2': () => second.promise,
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Pin “Note 1”' }));
    await user.click(screen.getByRole('button', { name: 'Pin “Note 2”' }));
    // Both requests are running, so neither card can send a second one.
    expect(screen.getByRole('button', { name: 'Pin “Note 1”' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pin “Note 2”' })).toBeDisabled();

    await act(async () => {
      first.resolve(ok);
      await first.promise;
    });
    await screen.findByText('Note pinned to the top.');
    expect(screen.getByRole('button', { name: 'Pin “Note 2”' })).toBeDisabled();

    await act(async () => {
      second.resolve(ok);
      await second.promise;
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Pin “Note 2”' })).toBeEnabled();
    });
  });

  it('shows an error toast when pinning fails', async () => {
    const { user } = renderApp({
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': notesPageReply([noteSummary(1)]),
        'PATCH /notes/1': errorReply(404, 'NOT_FOUND', 'Note not found.'),
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Pin “Note 1”' }));
    expect(await screen.findByText('That note no longer exists.')).toBeInTheDocument();
  });

  it('deletes a note only after confirming', async () => {
    let notes = [noteSummary(1, { title: 'Old idea' }), noteSummary(2)];
    const { api, user } = renderApp({
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': () => notesPageReply(notes),
        'DELETE /notes/1': () => {
          notes = notes.filter((note) => note.id !== 1);
          return { status: 200, body: { success: true, data: { id: 1 } } };
        },
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Delete “Old idea”' }));
    let dialog = screen.getByRole('alertdialog', { name: 'Delete this note?' });
    expect(dialog).toHaveTextContent('“Old idea” will be deleted permanently.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.requests.some((request) => request.method === 'DELETE')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Delete “Old idea”' }));
    dialog = screen.getByRole('alertdialog', { name: 'Delete this note?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete note' }));

    expect(await screen.findByText('Note deleted.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Old idea' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Note 2' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('goes to the previous page after deleting the last note on a page', async () => {
    let total = 13;
    const { user } = renderApp({
      route: '/?page=2',
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': ({ params }) =>
          params.page === '2'
            ? notesPageReply([noteSummary(13)], { page: 2, totalItems: total })
            : notesPageReply(
                Array.from({ length: 12 }, (_, index) => noteSummary(index + 1)),
                { totalItems: total },
              ),
        'DELETE /notes/13': () => {
          total = 12;
          return { status: 200, body: { success: true, data: { id: 13 } } };
        },
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Delete “Note 13”' }));
    await user.click(screen.getByRole('button', { name: 'Delete note' }));

    await waitFor(() => {
      expect(location()).toBe('/');
    });
    expect(await screen.findByRole('link', { name: 'Note 12' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
  });

  it('keeps a search started while a delete was running', async () => {
    const removal = deferred<FakeReply>();
    const { router, user } = renderApp({
      route: '/?q=old&page=2',
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': ({ params }) =>
          params.search === 'new'
            ? notesPageReply([noteSummary(1, { title: 'New result' })])
            : notesPageReply([noteSummary(13)], { page: 2, totalItems: 13 }),
        'DELETE /notes/13': () => removal.promise,
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Delete “Note 13”' }));
    await user.click(screen.getByRole('button', { name: 'Delete note' }));
    // While the delete runs, the user goes to another search (e.g. with Back or Forward).
    await act(async () => {
      await router.navigate('/?q=new');
    });
    await act(async () => {
      removal.resolve({ status: 200, body: { success: true, data: { id: 13 } } });
      await removal.promise;
    });

    expect(await screen.findByText('Note deleted.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'New result' })).toBeInTheDocument();
    expect(location()).toBe('/?q=new');
  });

  it('treats a note that was already deleted as deleted', async () => {
    const { user } = renderApp({
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': notesPageReply([noteSummary(1)]),
        'DELETE /notes/1': errorReply(404, 'NOT_FOUND', 'Note not found.'),
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Delete “Note 1”' }));
    await user.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(await screen.findByText('That note was already deleted.')).toBeInTheDocument();
  });

  it('keeps the note and explains when deleting fails', async () => {
    const { user } = renderApp({
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': notesPageReply([noteSummary(1)]),
        'DELETE /notes/1': 'network-error',
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Delete “Note 1”' }));
    await user.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(await screen.findByText(/could not reach the server/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Note 1' })).toBeInTheDocument();
  });

  it('jumps to the last real page when the page number is too high', async () => {
    renderApp({ route: '/?page=9', api: { 'GET /auth/me': userReply(), 'GET /notes': twoPages } });

    await waitFor(() => {
      expect(location()).toBe('/?page=2');
    });
    expect(await screen.findByRole('link', { name: 'Note 13' })).toBeInTheDocument();
  });

  it('says "no notes yet" when I have no notes', async () => {
    renderApp({ api: { 'GET /auth/me': userReply() } });

    expect(await screen.findByRole('heading', { name: 'No notes yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create your first note' })).toHaveAttribute(
      'href',
      '/notes/new',
    );
  });

  it('says that nothing matches a search, and offers to clear it', async () => {
    const { user } = renderApp({ route: '/?q=zebra', api: { 'GET /auth/me': userReply() } });

    expect(
      await screen.findByRole('heading', { name: 'No notes match “zebra”' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'No notes yet' })).not.toBeInTheDocument();
    expect(screen.getByText('0 matching notes')).toBeInTheDocument();

    const emptyState = screen.getByRole('region', { name: 'No notes match “zebra”' });
    await user.click(within(emptyState).getByRole('button', { name: 'Clear search' }));
    expect(location()).toBe('/');
  });

  it('says when there are no pinned notes, and offers to show all', async () => {
    const { user } = renderApp({ route: '/?filter=pinned', api: { 'GET /auth/me': userReply() } });

    expect(await screen.findByRole('heading', { name: 'No pinned notes' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all notes' }));
    expect(location()).toBe('/');
  });

  it('shows an error with a working "Try again" button', async () => {
    let fail = true;
    const { user } = renderApp({
      api: {
        'GET /auth/me': userReply(),
        'GET /notes': () => (fail ? 'network-error' : notesPageReply([noteSummary(1)])),
      },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t load your notes');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('link', { name: 'Note 1' })).toBeInTheDocument();
    expect(screen.queryByText('We couldn’t load your notes')).not.toBeInTheDocument();
  });
});
