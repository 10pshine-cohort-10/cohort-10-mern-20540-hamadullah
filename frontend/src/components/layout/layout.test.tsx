import { screen } from '@testing-library/react';
import { notLoggedIn, userReply } from '../../test/fake-api';
import { renderApp } from '../../test/render';
import { systemPreference } from '../../test/setup';
import { initials } from '../../lib/initials';

async function openLogin() {
  const view = renderApp({ route: '/login', api: { 'GET /auth/me': notLoggedIn } });
  await screen.findByRole('heading', { name: 'Welcome back' });
  return view;
}

describe('theme toggle', () => {
  it('switches between light and dark and remembers the choice', async () => {
    const { user } = await openLogin();

    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('notes-theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem('notes-theme')).toBe('light');
  });

  it('starts with the saved theme', async () => {
    window.localStorage.setItem('notes-theme', 'dark');
    await openLogin();

    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('follows the system preference when nothing is saved', async () => {
    systemPreference.dark = true;
    await openLogin();

    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('ignores an invalid saved value', async () => {
    window.localStorage.setItem('notes-theme', 'purple');
    await openLogin();

    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

describe('user menu', () => {
  async function openDashboard() {
    const view = renderApp({ route: '/', api: { 'GET /auth/me': userReply() } });
    await screen.findByRole('heading', { name: 'My notes' });
    const button = screen.getByRole('button', { name: 'Account menu for Ada Lovelace' });
    return { ...view, button };
  }

  it('shows the user’s initials, and their name and email when opened', async () => {
    const { user, button } = await openDashboard();

    expect(button).toHaveTextContent('AL');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);

    const menu = screen.getByRole('menu', { name: 'Account' });
    expect(menu).toHaveTextContent('Ada Lovelace');
    expect(menu).toHaveTextContent('ada@example.com');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls', menu.id);
  });

  it('works with the keyboard: arrow keys open and move, Escape closes and returns focus', async () => {
    const { user, button } = await openDashboard();
    button.focus();

    await user.keyboard('{ArrowDown}');
    const profile = screen.getByRole('menuitem', { name: 'Profile' });
    const logOut = screen.getByRole('menuitem', { name: 'Log out' });
    expect(profile).toHaveFocus();

    // Arrow keys move and wrap around; Home and End jump to the first and last item.
    const moves: [string, HTMLElement][] = [
      ['{ArrowDown}', logOut],
      ['{ArrowDown}', profile],
      ['{ArrowUp}', logOut],
      ['{Home}', profile],
      ['{End}', logOut],
    ];
    for (const [key, expected] of moves) {
      await user.keyboard(key);
      expect(expected).toHaveFocus();
    }

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('opens with Enter and closes with Tab', async () => {
    const { user, button } = await openDashboard();
    button.focus();

    await user.keyboard('{Enter}');
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.tab();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes when the user clicks outside it', async () => {
    const { user, button } = await openDashboard();

    await user.click(button);
    await user.click(screen.getByRole('heading', { name: 'My notes' }));

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('has a skip link to the main content', async () => {
    await openDashboard();

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });
});

describe('initials', () => {
  it('uses the first letters of the first and last names', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('grace brewster hopper')).toBe('GH');
    expect(initials('Ada')).toBe('A');
    expect(initials('   ')).toBe('');
  });
});
