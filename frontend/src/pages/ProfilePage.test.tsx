import { screen, within } from '@testing-library/react';
import { noteSummary, notesPageReply, testUser, userReply } from '../test/fake-api';
import type { FakeRoutes } from '../test/fake-api';
import { renderApp } from '../test/render';

function openProfile(api: FakeRoutes = {}) {
  return renderApp({ route: '/profile', api: { 'GET /auth/me': userReply(), ...api } });
}

describe('Profile page', () => {
  it('shows my name, email, join date and how many notes I have', async () => {
    const { api } = openProfile({
      'GET /notes': notesPageReply([noteSummary(1)], { limit: 1, totalItems: 27 }),
    });

    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument();
    const details = screen.getByRole('region', { name: testUser.name });
    expect(within(details).getAllByText(testUser.email).length).toBeGreaterThan(0);
    expect(within(details).getByText('1 January 2026')).toHaveAttribute(
      'datetime',
      testUser.createdAt,
    );
    expect(await within(details).findByRole('link', { name: '27 notes' })).toHaveAttribute(
      'href',
      '/',
    );
    // Only the total is needed, so it asks for a single note.
    expect(api.requests.find((request) => request.url === '/notes')?.params.limit).toBe('1');
  });

  it('says "1 note" for a single note', async () => {
    openProfile({ 'GET /notes': notesPageReply([noteSummary(1)], { limit: 1 }) });
    expect(await screen.findByRole('link', { name: '1 note' })).toBeInTheDocument();
  });

  it('offers to try again when the note count cannot be loaded', async () => {
    let fail = true;
    const { user } = openProfile({
      'GET /notes': () => (fail ? 'network-error' : notesPageReply([], { limit: 1 })),
    });

    expect(await screen.findByText('Couldn’t load')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: '0 notes' })).toBeInTheDocument();
  });

  it('logs out', async () => {
    const { user } = openProfile({
      'POST /auth/logout': { status: 200, body: { success: true, data: null } },
    });

    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByText('You have been logged out.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('keeps me logged in with a clear error and a retry when logging out fails', async () => {
    const { api, user } = openProfile({ 'POST /auth/logout': 'network-error' });

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('You are still logged in');
    expect(alert).toHaveTextContent('could not reach the server');
    expect(screen.getByTestId('location')).toHaveTextContent('/profile');
    expect(screen.getByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

    api.respond('POST /auth/logout', { status: 200, body: { success: true, data: null } });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('You have been logged out.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('is reachable from the account menu', async () => {
    const { user } = renderApp({ api: { 'GET /auth/me': userReply() } });

    await user.click(
      await screen.findByRole('button', { name: `Account menu for ${testUser.name}` }),
    );
    const profileItem = screen.getByRole('menuitem', { name: 'Profile' });
    expect(profileItem).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(profileItem).toHaveFocus();

    await user.click(profileItem);
    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
