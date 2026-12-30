import { act, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { apiClient } from '../api/client';
import { AppLayout } from '../components/layout/AppLayout';
import { LoginPage } from '../pages/LoginPage';
import { ProtectedRoute } from '../routes/ProtectedRoute';
import { PublicOnlyRoute } from '../routes/PublicOnlyRoute';
import { errorReply, userReply } from '../test/fake-api';
import type { FakeRoutes } from '../test/fake-api';
import { renderApp } from '../test/render';
import { SESSION_RECHECK_INTERVAL_MS } from './AuthProvider';

/** A protected page that calls the API, like the real notes pages will. */
function NotesPage() {
  return (
    <>
      <h1>Notes page</h1>
      <button
        type="button"
        onClick={() => {
          apiClient.get('/notes').catch(() => undefined);
        }}
      >
        Load notes
      </button>
    </>
  );
}

function TestRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<h1>Home page</h1>} />
          <Route path="/notes" element={<NotesPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

const expired = errorReply(401, 'TOKEN_EXPIRED', 'Your session has expired. Please log in again.');

async function openNotes(api: FakeRoutes) {
  const view = renderApp({
    route: '/notes',
    api: { 'GET /auth/me': userReply(), ...api },
    children: <TestRoutes />,
  });
  await screen.findByRole('heading', { name: 'Notes page' });
  return view;
}

async function logIn(user: Awaited<ReturnType<typeof openNotes>>['user'], password: string) {
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

/** Pretends the user switched back to this browser tab. */
async function returnToTab() {
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
    await Promise.resolve();
  });
}

describe('session handling', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends the user to login with a friendly message when a request finds the session expired, then back', async () => {
    const { user } = await openNotes({ 'GET /notes': expired, 'POST /auth/login': userReply() });

    await user.click(screen.getByRole('button', { name: 'Load notes' }));

    expect(await screen.findByText('Your session has expired')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');

    await logIn(user, 'secret123');
    expect(await screen.findByRole('heading', { name: 'Notes page' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/notes');
  });

  it('replaces the expired message with the real error when the password is wrong', async () => {
    const { user } = await openNotes({
      'GET /notes': expired,
      'POST /auth/login': errorReply(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.'),
    });
    await user.click(screen.getByRole('button', { name: 'Load notes' }));
    await screen.findByText('Your session has expired');

    await logIn(user, 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(screen.queryByText('Your session has expired')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('notices an expired session when the user comes back to the tab', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { api } = await openNotes({});

    api.respond('GET /auth/me', errorReply(401, 'UNAUTHENTICATED', 'Please log in to continue.'));
    now.mockReturnValue(1_000_000 + SESSION_RECHECK_INTERVAL_MS);
    await returnToTab();

    expect(await screen.findByText('Your session has expired')).toBeInTheDocument();
  });

  it('does not re-check more often than the interval', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(5_000_000);
    const { api } = await openNotes({});

    now.mockReturnValue(5_000_000 + SESSION_RECHECK_INTERVAL_MS - 1);
    await returnToTab();
    document.dispatchEvent(new Event('visibilitychange'));

    expect(api.requests.filter((request) => request.url === '/auth/me')).toHaveLength(1);
  });

  it('keeps the user logged in when a re-check fails only because they are offline', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(9_000_000);
    const { api } = await openNotes({});

    api.respond('GET /auth/me', 'network-error');
    now.mockReturnValue(9_000_000 + SESSION_RECHECK_INTERVAL_MS);
    await returnToTab();

    expect(api.requests.filter((request) => request.url === '/auth/me')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Notes page' })).toBeInTheDocument();
  });

  it('logs out from the user menu and does not return to the old page afterwards', async () => {
    const { user, api } = await openNotes({
      'POST /auth/logout': {
        status: 200,
        body: { success: true, data: { message: 'Logged out.' } },
      },
      'POST /auth/login': userReply(),
    });

    await user.click(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));

    expect(await screen.findByText('You have been logged out.')).toBeInTheDocument();
    expect(api.requests.some((request) => request.url === '/auth/logout')).toBe(true);

    await logIn(user, 'secret123');
    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
  });

  it('still signs the user out on this device if the logout request fails', async () => {
    const { user } = await openNotes({ 'POST /auth/logout': 'network-error' });

    await user.click(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });
});
