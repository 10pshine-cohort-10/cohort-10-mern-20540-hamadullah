import { act, screen, within } from '@testing-library/react';
import { deferred, errorReply, notLoggedIn, userReply } from '../test/fake-api';
import type { FakeReply, FakeRoutes } from '../test/fake-api';
import { renderApp } from '../test/render';

async function openSignup(api: FakeRoutes = {}) {
  const view = renderApp({ route: '/signup', api: { 'GET /auth/me': notLoggedIn, ...api } });
  await screen.findByRole('heading', { name: 'Create your account' });
  return view;
}

async function fillForm(
  user: Awaited<ReturnType<typeof openSignup>>['user'],
  values: { name: string; email: string; password: string },
) {
  await user.type(screen.getByLabelText('Name'), values.name);
  await user.type(screen.getByLabelText('Email'), values.email);
  await user.type(screen.getByLabelText('Password'), values.password);
}

const validForm = { name: 'Ada', email: 'ada@example.com', password: 'secret123' };

describe('SignupPage', () => {
  it('validates every field with the backend messages', async () => {
    const { user, api } = await openSignup();

    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(0);
  });

  it('explains which password rule is missing and focuses the password', async () => {
    const { user } = await openSignup();

    await fillForm(user, { ...validForm, password: 'abcdefgh' });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Password must contain at least one number.')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveFocus();
  });

  it('ticks off the password rules as the user types', async () => {
    const { user } = await openSignup();
    const checklist = screen.getByRole('list', { name: 'Password requirements' });

    expect(within(checklist).getAllByText('(not yet)')).toHaveLength(3);
    await user.type(screen.getByLabelText('Password'), 'abc');
    expect(within(checklist).getAllByText('(done)')).toHaveLength(1);
    await user.type(screen.getByLabelText('Password'), 'defg1');
    expect(within(checklist).getAllByText('(done)')).toHaveLength(3);
    // Screen readers hear the rules when the password field gets focus.
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/At least 8 characters/);
  });

  it('shows "email already exists" under the email field and focuses it', async () => {
    const message = 'An account with this email already exists.';
    const { user } = await openSignup({
      'POST /auth/signup': errorReply(409, 'EMAIL_TAKEN', message, [{ field: 'email', message }]),
    });

    await fillForm(user, validForm);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(message);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows rate limiting above the form', async () => {
    const { user } = await openSignup({
      'POST /auth/signup': errorReply(429, 'TOO_MANY_REQUESTS', 'Too many attempts.', undefined, {
        'retry-after': '30',
      }),
    });

    await fillForm(user, validForm);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Please wait 30 seconds and try again.',
    );
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
  });

  it('creates the account with trimmed values and opens the dashboard', async () => {
    const { user, api } = await openSignup({ 'POST /auth/signup': userReply(undefined, 201) });

    await fillForm(user, {
      name: '  Ada Lovelace ',
      email: ' ada@example.com ',
      password: 'secret123',
    });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'My notes' })).toBeInTheDocument();
    expect(api.requests.find((request) => request.url === '/auth/signup')?.body).toEqual({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'secret123',
    });
  });

  it('keeps the fields read-only while the account is being created', async () => {
    const reply = deferred<FakeReply>();
    const { user } = await openSignup({ 'POST /auth/signup': () => reply.promise });
    await fillForm(user, validForm);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    // An error from the server must match what was sent, so nothing can change meanwhile.
    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('readonly');
    await user.type(email, 'x');
    expect(email).toHaveValue('ada@example.com');

    await act(async () => {
      reply.resolve(
        errorReply(409, 'EMAIL_TAKEN', 'An account with this email already exists.', [
          { field: 'email', message: 'An account with this email already exists.' },
        ]),
      );
      await reply.promise;
    });
    expect(
      await screen.findByText('An account with this email already exists.'),
    ).toBeInTheDocument();
    expect(email).not.toHaveAttribute('readonly');
    expect(email).toHaveValue('ada@example.com');
  });

  it('links back to login', async () => {
    const { user } = await openSignup();

    await user.click(screen.getByRole('link', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });
});
