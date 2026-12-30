/** The only link types the server keeps (see backend/src/utils/html.ts). */
const SAFE_LINK = /^(https?:\/\/|mailto:)/i;
/** "javascript:", "data:", "ftp:" ... but not "localhost:3000" (a colon followed by a port). */
const OTHER_SCHEME = /^[a-z][a-z0-9+.-]*:(?!\d)/i;
/*
 * name@domain where the domain has a dot with something on both sides. The domain is read as
 * one character, then up to the first dot, then the rest, so the pattern never backtracks.
 */
const EMAIL = /^[^\s@/]+@[^\s@/][^\s@/.]*\.[^\s@/]+$/;

function parses(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'mailto:' ? parsed.pathname !== '' : parsed.hostname !== '';
  } catch {
    return false;
  }
}

/** True for http, https and mailto links that a browser can actually open. */
export function isSafeLinkUrl(url: string): boolean {
  return SAFE_LINK.test(url) && !/\s/.test(url) && parses(url);
}

/**
 * Turns what the user typed into a safe link, or null if it is not allowed.
 * "example.com" -> "https://example.com", "ada@example.com" -> "mailto:ada@example.com",
 * "javascript:alert(1)" -> null.
 */
export function normalizeLinkUrl(input: string): string | null {
  const value = input.trim();
  if (value === '' || /\s/.test(value)) {
    return null;
  }
  if (SAFE_LINK.test(value)) {
    return isSafeLinkUrl(value) ? value : null;
  }
  if (OTHER_SCHEME.test(value)) {
    return null;
  }
  if (EMAIL.test(value)) {
    return `mailto:${value}`;
  }
  const withScheme = `https://${value.replace(/^\/+/, '')}`;
  if (!isSafeLinkUrl(withScheme)) {
    return null;
  }
  const { hostname } = new URL(withScheme);
  return hostname.includes('.') || hostname === 'localhost' ? withScheme : null;
}
