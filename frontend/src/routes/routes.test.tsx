import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { LoginPage } from '../pages/LoginPage';
import { deferred, errorReply, notLoggedIn, userReply } from '../test/fake-api';
import type { FakeReply } from '../test/fake-api';
import { renderApp } from '../test/render';
import { ProtectedRoute } from './ProtectedRoute';
import { PublicOnlyRoute } from './PublicOnlyRoute';

/** A small route tree so the guards can be tested with simple pages. */
function TestRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<h1>Home page</h1>} />
        <Route path="/secret" element={<h1>Secret page</h1>} />
      </Route>
    </Routes>
  );
}

describe('route guards', () => {
  it('shows only the session check while waiting, never a flash of the wrong page', async () => {
    const me = deferred<FakeReply>();
    renderApp({
      route: '/secret',
      api: { 'GET /auth/me': () => me.promise },
      children: <TestRoutes />,
    });

    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…');
    expect(screen.queryByRole('heading', { name: 'Secret page' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Welcome back' })).not.toBeInTheDocument();

    me.resolve(userReply());
    expect(await screen.findByRole('heading', { name: 'Secret page' })).toBeInTheDocument();
  });

  it('sends a visitor without a session to login, then on to the page they wanted', async () => {
    const { user } = renderApp({
      route: '/secret?tab=2',
      api: { 'GET /auth/me': notLoggedIn, 'POST /auth/login': userReply() },
      children: <TestRoutes />,
    });

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    // A first visit is not an expired session.
    expect(screen.queryByText(/session has expired/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Secret page' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/secret?tab=2');
  });

  it('sends a logged-in user away from the login page', async () => {
    renderApp({ route: '/login', api: { 'GET /auth/me': userReply() }, children: <TestRoutes /> });

    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
  });

  it('says the session expired when the cookie holds an expired token', async () => {
    renderApp({
      route: '/secret',
      api: { 'GET /auth/me': errorReply(401, 'TOKEN_EXPIRED', 'Your session has expired.') },
      children: <TestRoutes />,
    });

    expect(await screen.findByText('Your session has expired')).toBeInTheDocument();
  });

  it('offers a retry when the server cannot be reached, then continues', async () => {
    const { user, api } = renderApp({
      route: '/secret',
      api: { 'GET /auth/me': 'network-error' },
      children: <TestRoutes />,
    });

    expect(
      await screen.findByRole('heading', { name: 'We can’t reach the server' }),
    ).toBeInTheDocument();

    api.respond('GET /auth/me', userReply());
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Secret page' })).toBeInTheDocument();
  });

  it('shows the retry screen on public pages too', async () => {
    renderApp({
      route: '/login',
      api: { 'GET /auth/me': 'network-error' },
      children: <TestRoutes />,
    });

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('app routes', () => {
  it('shows a 404 page for unknown addresses', async () => {
    const { user } = renderApp({ route: '/no/such/page', api: { 'GET /auth/me': userReply() } });

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Go to my notes' }));
    expect(await screen.findByRole('heading', { name: 'Welcome, Ada' })).toBeInTheDocument();
  });

  it('opens the dashboard with navigation for a logged-in user', async () => {
    renderApp({ route: '/', api: { 'GET /auth/me': userReply() } });

    expect(await screen.findByRole('heading', { name: 'Welcome, Ada' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav).toContainElement(screen.getByRole('link', { name: 'My notes' }));
    expect(screen.getByRole('link', { name: 'My notes' })).toHaveAttribute('aria-current', 'page');
  });
});
