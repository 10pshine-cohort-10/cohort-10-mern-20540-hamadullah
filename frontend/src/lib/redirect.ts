/**
 * Where to go after logging in. Only paths inside this app are allowed
 * ("/notes/3"), never other sites ("//evil.example" or "https://...").
 */
export function safeRedirectPath(candidate: unknown, fallback = '/'): string {
  if (typeof candidate !== 'string') {
    return fallback;
  }
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.startsWith('/\\')) {
    return fallback;
  }
  if (candidate === '/login' || candidate === '/signup') {
    return fallback;
  }
  return candidate;
}

/** The shape of router state when a protected page sends someone to /login. */
export interface LoginRedirectState {
  from?: string;
}

export function readRedirectFrom(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state) {
    return safeRedirectPath((state as LoginRedirectState).from);
  }
  return '/';
}
