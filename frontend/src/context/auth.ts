import { createContext, useContext } from 'react';
import type { LoginInput, SignupInput, User } from '../api/auth';

/**
 * - checking: asking the server whether the cookie is still valid (first load)
 * - authenticated / unauthenticated: we know the answer
 * - unavailable: the server could not be reached, so we cannot know yet
 */
export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated' | 'unavailable';

/** Why the user is no longer logged in, so the login page can explain it. */
export type SessionEndReason = 'expired' | 'logged-out' | null;

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  endReason: SessionEndReason;
  login: (input: LoginInput) => Promise<void>;
  signup: (input: SignupInput) => Promise<void>;
  logout: () => Promise<void>;
  /** Re-runs the session check (used by "Try again" when the server was unreachable). */
  retrySessionCheck: () => void;
  clearEndReason: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return value;
}
