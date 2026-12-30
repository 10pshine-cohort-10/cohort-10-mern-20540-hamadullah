import { isSafeLinkUrl, normalizeLinkUrl } from './links';

describe('normalizeLinkUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com'],
    ['http://example.com/a?b=1#c', 'http://example.com/a?b=1#c'],
    ['  HTTPS://Example.com  ', 'HTTPS://Example.com'],
    ['example.com', 'https://example.com'],
    ['www.example.com/path', 'https://www.example.com/path'],
    ['localhost:5173/notes', 'https://localhost:5173/notes'],
    ['ada@example.com', 'mailto:ada@example.com'],
    ['mailto:ada@example.com', 'mailto:ada@example.com'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeLinkUrl(input)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'ftp://example.com',
    'file:///etc/passwd',
    'https://exa mple.com',
    'not a link',
    'word',
    'https://',
    'mailto:',
  ])('rejects %j', (input) => {
    expect(normalizeLinkUrl(input)).toBeNull();
  });

  it('answers quickly for a long input that looks almost like an email', () => {
    /*
     * The old email pattern backtracked on this: its time grew with the square of the length
     * and it took about 9 seconds. The current code takes about 150 ms, almost all of it URL
     * parsing, so the 2 second limit leaves room for a busy machine and still catches the old
     * pattern.
     */
    const input = `a@${'.'.repeat(100_000)}/`;
    const started = performance.now();
    normalizeLinkUrl(input);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe('isSafeLinkUrl', () => {
  it('allows only http, https and mailto links that parse', () => {
    expect(isSafeLinkUrl('https://example.com')).toBe(true);
    expect(isSafeLinkUrl('mailto:ada@example.com')).toBe(true);
    expect(isSafeLinkUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeLinkUrl('example.com')).toBe(false);
    expect(isSafeLinkUrl('https://a b.com')).toBe(false);
  });
});
