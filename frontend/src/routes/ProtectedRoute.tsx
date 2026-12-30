import type { ReactElement } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { ServerUnavailableScreen, SessionCheckScreen } from '../components/layout/FullPageStatus';
import { useAuth } from '../context/auth';
import type { LoginRedirectState } from '../lib/redirect';

/**
 * Renders the page only for logged-in users. Others go to /login, remembering
 * where they wanted to go (except after a deliberate logout).
 */
export function ProtectedRoute(): ReactElement {
  const { status, endReason, retrySessionCheck } = useAuth();
  const location = useLocation();

  if (status === 'checking') {
    return <SessionCheckScreen />;
  }
  if (status === 'unavailable') {
    return <ServerUnavailableScreen onRetry={retrySessionCheck} />;
  }
  if (status === 'unauthenticated') {
    const state: LoginRedirectState | undefined =
      endReason === 'logged-out'
        ? undefined
        : { from: `${location.pathname}${location.search}${location.hash}` };
    return <Navigate to="/login" replace state={state} />;
  }
  return <Outlet />;
}
