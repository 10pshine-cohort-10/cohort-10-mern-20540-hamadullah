import { readRedirectFrom, safeRedirectPath } from './redirect';

describe('redirect helpers', () => {
  it('allows paths inside the app', () => {
    expect(safeRedirectPath('/notes/3?tab=a#top')).toBe('/notes/3?tab=a#top');
  });

  it('refuses other sites and odd values', () => {
    for (const value of [
      '//evil.example',
      '/\\evil.example',
      'https://evil.example',
      'notes',
      42,
    ]) {
      expect(safeRedirectPath(value)).toBe('/');
    }
  });

  it('never redirects back to the login or signup page', () => {
    expect(safeRedirectPath('/login')).toBe('/');
    expect(safeRedirectPath('/signup')).toBe('/');
  });

  it('reads "from" out of router state', () => {
    expect(readRedirectFrom({ from: '/secret' })).toBe('/secret');
    expect(readRedirectFrom(null)).toBe('/');
    expect(readRedirectFrom({})).toBe('/');
  });
});
