import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { authApi } from '../api/auth';
import type { LoginInput, SignupInput, User } from '../api/auth';
import { onSessionExpired, toApiError } from '../api/client';
import { clearDrafts, pauseDraftSaving, resumeDraftSaving } from '../lib/drafts';
import { AuthContext } from './auth';
import type { AuthStatus, SessionEndReason } from './auth';

/** How often, at most, the session is re-checked when the user comes back to the tab. */
export const SESSION_RECHECK_INTERVAL_MS = 30_000;

interface AuthState {
  status: AuthStatus;
  user: User | null;
  endReason: SessionEndReason;
}

/**
 * Knows who is logged in. The login token itself lives only in an httpOnly cookie,
 * so this provider just keeps the user's public details in memory.
 */
export function AuthProvider({ children }: { children: ReactNode }): ReactElement {
  const [state, setState] = useState<AuthState>({
    status: 'checking',
    user: null,
    endReason: null,
  });
  // A ref mirrors the status so event listeners always read the latest value.
  const statusRef = useRef<AuthStatus>('checking');
  const lastCheckRef = useRef(0);

  const applyState = useCallback((next: AuthState) => {
    statusRef.current = next.status;
    setState(next);
  }, []);

  const endSession = useCallback(
    (endReason: SessionEndReason) => {
      applyState({ status: 'unauthenticated', user: null, endReason });
    },
    [applyState],
  );

  const startSession = useCallback(
    (user: User) => {
      lastCheckRef.current = Date.now();
      // Unsaved drafts belong to one person: drop any left by a different user in this tab.
      clearDrafts(user.id);
      resumeDraftSaving();
      applyState({ status: 'authenticated', user, endReason: null });
    },
    [applyState],
  );

  // State changes only when the server answers (inside the promise callbacks).
  const checkSession = useCallback((): Promise<void> => {
    lastCheckRef.current = Date.now();
    return authApi.me().then(
      (user) => {
        startSession(user);
      },
      (error: unknown) => {
        const apiError = toApiError(error);
        if (apiError.status === 401) {
          // Logged in a moment ago, or the server says the token expired: tell the user.
          const wasLoggedIn = statusRef.current === 'authenticated';
          endSession(wasLoggedIn || apiError.code === 'TOKEN_EXPIRED' ? 'expired' : null);
        } else if (statusRef.current === 'checking') {
          applyState({ status: 'unavailable', user: null, endReason: null });
        }
        // Any other failure while logged in (e.g. offline) keeps the current session.
      },
    );
  }, [applyState, endSession, startSession]);

  // 1. Check the cookie once when the app loads.
  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  // 2. Any protected request that answers 401 means the session ended.
  useEffect(
    () =>
      onSessionExpired(() => {
        if (statusRef.current === 'authenticated') {
          endSession('expired');
        }
      }),
    [endSession],
  );

  // 3. Re-check when the user returns to the tab, so an expired session is noticed.
  useEffect(() => {
    const recheck = () => {
      const due = Date.now() - lastCheckRef.current >= SESSION_RECHECK_INTERVAL_MS;
      if (document.visibilityState === 'visible' && statusRef.current === 'authenticated' && due) {
        void checkSession();
      }
    };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [checkSession]);

  const login = useCallback(
    async (input: LoginInput) => {
      startSession(await authApi.login(input));
    },
    [startSession],
  );

  const signup = useCallback(
    async (input: SignupInput) => {
      startSession(await authApi.signup(input));
    },
    [startSession],
  );

  const logout = useCallback(async () => {
    // From now on, an editor that closes does not write its text back to storage.
    pauseDraftSaving();
    try {
      await authApi.logout();
    } finally {
      // Forget the user (and any unsaved drafts) even if the request failed;
      // the cookie expires on its own.
      clearDrafts();
      endSession('logged-out');
    }
  }, [endSession]);

  const retrySessionCheck = useCallback(() => {
    applyState({ status: 'checking', user: null, endReason: null });
    void checkSession();
  }, [applyState, checkSession]);

  const clearEndReason = useCallback(() => {
    setState((current) => (current.endReason === null ? current : { ...current, endReason: null }));
  }, []);

  const value = useMemo(
    () => ({ ...state, login, signup, logout, retrySessionCheck, clearEndReason }),
    [state, login, signup, logout, retrySessionCheck, clearEndReason],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
