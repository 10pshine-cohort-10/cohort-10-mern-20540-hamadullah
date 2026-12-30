import { screen } from '@testing-library/react';
import { deferred, errorReply, notLoggedIn, testUser, userReply } from '../test/fake-api';
import type { FakeReply, FakeRoutes } from '../test/fake-api';
import { renderApp } from '../test/render';

async function openLogin(api: FakeRoutes = {}) {
  const view = renderApp({ route: '/login', api: { 'GET /auth/me': notLoggedIn, ...api } });
  await screen.findByRole('heading', { name: 'Welcome back' });
  return view;
}

async function submitLogin(
  user: Awaited<ReturnType<typeof openLogin>>['user'],
  password = 'secret123',
) {
  await user.type(screen.getByLabelText('Email'), testUser.email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('LoginPage', () => {
  it('shows an error for each empty field and focuses the first one', async () => {
    const { user, api } = await openLogin();

    await user.click(screen.getByRole('button', { name: 'Log in' }));

    const email = screen.getByLabelText('Email');
    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Email is required.');
    expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(0);
  });

  it('checks the email when leaving the field and clears the error once it is fixed', async () => {
    const { user } = await openLogin();
    const email = screen.getByLabelText('Email');

    await user.type(email, 'ada@');
    await user.tab();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();

    await user.type(email, 'example.com');
    expect(screen.queryByText('Enter a valid email address.')).not.toBeInTheDocument();
  });

  it('does not complain about an empty field just because the user tabbed past it', async () => {
    const { user } = await openLogin();

    await user.click(screen.getByLabelText('Email'));
    await user.tab();

    expect(screen.queryByText('Email is required.')).not.toBeInTheDocument();
  });

  it('shows and hides the password', async () => {
    const { user } = await openLogin();
    const password = screen.getByLabelText('Password');

    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('shows a loading state, sends the trimmed email and opens the dashboard', async () => {
    const reply = deferred<FakeReply>();
    const { user, api } = await openLogin({ 'POST /auth/login': () => reply.promise });

    await user.type(screen.getByLabelText('Email'), '  ada@example.com ');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    const button = screen.getByRole('button', { name: 'Logging in…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');

    reply.resolve(userReply());
    expect(await screen.findByRole('heading', { name: 'Welcome, Ada' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
    expect(api.requests.find((request) => request.url === '/auth/login')?.body).toEqual({
      email: 'ada@example.com',
      password: 'secret123',
    });
  });

  it('shows the server message for a wrong password and stays on the page', async () => {
    const { user } = await openLogin({
      'POST /auth/login': errorReply(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.'),
    });

    await submitLogin(user, 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(screen.queryByText(/session has expired/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('explains rate limiting (429) with the wait time from the server', async () => {
    const { user } = await openLogin({
      'POST /auth/login': errorReply(429, 'TOO_MANY_REQUESTS', 'Too many attempts.', undefined, {
        'retry-after': '600',
      }),
    });

    await submitLogin(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Please wait 10 minutes and try again.',
    );
  });

  it('explains when the server cannot be reached', async () => {
    const { user } = await openLogin({ 'POST /auth/login': 'network-error' });

    await submitLogin(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not reach the server.');
  });

  it('puts server field errors under the matching field', async () => {
    const { user } = await openLogin({
      'POST /auth/login': errorReply(
        400,
        'VALIDATION_ERROR',
        'Please fix the highlighted fields.',
        [{ field: 'email', message: 'Email must be at most 255 characters.' }],
      ),
    });

    await submitLogin(user);

    expect(await screen.findByText('Email must be at most 255 characters.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('never stores anything about the session in browser storage', async () => {
    const { user } = await openLogin({ 'POST /auth/login': userReply() });

    await submitLogin(user);
    await screen.findByRole('heading', { name: 'Welcome, Ada' });

    // Only the theme choice is remembered; the login token lives in an httpOnly cookie.
    expect(Object.keys(window.localStorage)).toEqual(['notes-theme']);
    expect(window.sessionStorage).toHaveLength(0);
  });

  it('links to the signup page', async () => {
    const { user } = await openLogin();

    await user.click(screen.getByRole('link', { name: 'Create an account' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
  });
});
