import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { authApi } from '../api/auth';
import type { LoginInput, SignupInput, User } from '../api/auth';
import { beginApiSession, currentApiSession, onSessionExpired, toApiError } from '../api/client';
import { clearDrafts, setDraftOwner } from '../lib/drafts';
import { AuthContext } from './auth';
import type { AuthStatus, SessionEndReason } from './auth';

/** How often, at most, the session is re-checked when the user comes back to the tab. */
export const SESSION_RECHECK_INTERVAL_MS = 30_000;

/**
 * Tabs of this app tell each other when someone logs in or out, so every tab checks at
 * once who is logged in now. The message carries no user data: the cookie is the truth.
 */
export const SESSION_CHANNEL_NAME = 'notes-session';
export const SESSION_CHANGED_MESSAGE = 'session-changed';

function openSessionChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel(SESSION_CHANNEL_NAME);
}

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
  // Refs mirror the state so event listeners always read the latest values.
  const statusRef = useRef<AuthStatus>('checking');
  const userIdRef = useRef<number | null>(null);
  const lastCheckRef = useRef(0);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const applyState = useCallback((next: AuthState) => {
    statusRef.current = next.status;
    userIdRef.current = next.user?.id ?? null;
    setState(next);
  }, []);

  const endSession = useCallback(
    (endReason: SessionEndReason) => {
      beginApiSession();
      applyState({ status: 'unauthenticated', user: null, endReason });
    },
    [applyState],
  );

  const startSession = useCallback(
    (user: User) => {
      lastCheckRef.current = Date.now();
      const sameUser = statusRef.current === 'authenticated' && userIdRef.current === user.id;
      if (!sameUser) {
        beginApiSession();
      }
      // Drafts belong to one person. From now on only this user's editor may write them
      // (an editor of a previous user that is closing cannot), and any left by a
      // different user in this tab are removed.
      setDraftOwner(user.id);
      clearDrafts(user.id);
      applyState({ status: 'authenticated', user, endReason: null });
    },
    [applyState],
  );

  const announceSessionChange = useCallback(() => {
    channelRef.current?.postMessage(SESSION_CHANGED_MESSAGE);
  }, []);

  // State changes only when the server answers (inside the promise callbacks).
  const checkSession = useCallback((): Promise<void> => {
    lastCheckRef.current = Date.now();
    // A login or logout while this check runs makes its answer out of date.
    const session = currentApiSession();
    return authApi.me().then(
      (user) => {
        if (session === currentApiSession()) {
          startSession(user);
        }
      },
      (error: unknown) => {
        if (session !== currentApiSession()) {
          return;
        }
        const apiError = toApiError(error);
        if (apiError.status === 401 && statusRef.current === 'unauthenticated') {
          // Already logged out (e.g. another tab logged out too): keep the login page's message.
          return;
        }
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

  // 4. Another tab logged in or out (perhaps as someone else): find out who is logged in now.
  useEffect(() => {
    const channel = openSessionChannel();
    channelRef.current = channel;
    if (!channel) {
      return undefined;
    }
    const onMessage = (event: MessageEvent) => {
      if (event.data === SESSION_CHANGED_MESSAGE && statusRef.current !== 'checking') {
        void checkSession();
      }
    };
    channel.addEventListener('message', onMessage);
    return () => {
      channel.removeEventListener('message', onMessage);
      channel.close();
      channelRef.current = null;
    };
  }, [checkSession]);

  const login = useCallback(
    async (input: LoginInput) => {
      startSession(await authApi.login(input));
      announceSessionChange();
    },
    [startSession, announceSessionChange],
  );

  const signup = useCallback(
    async (input: SignupInput) => {
      startSession(await authApi.signup(input));
      announceSessionChange();
    },
    [startSession, announceSessionChange],
  );

  const logout = useCallback(async () => {
    // Only the server can remove the httpOnly cookie. If the request fails, this throws
    // and nothing changes here: the user stays logged in and keeps their drafts.
    await authApi.logout();
    // An editor that closes because of the logout does not write its text back.
    setDraftOwner(null);
    clearDrafts();
    endSession('logged-out');
    announceSessionChange();
  }, [endSession, announceSessionChange]);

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
