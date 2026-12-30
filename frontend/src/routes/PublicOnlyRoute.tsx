import type { ReactElement } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { ServerUnavailableScreen, SessionCheckScreen } from '../components/layout/FullPageStatus';
import { useAuth } from '../context/auth';
import { readRedirectFrom } from '../lib/redirect';

/** Login and signup pages. A logged-in user is sent on to where they were going. */
export function PublicOnlyRoute(): ReactElement {
  const { status, retrySessionCheck } = useAuth();
  const location = useLocation();

  if (status === 'checking') {
    return <SessionCheckScreen />;
  }
  if (status === 'unavailable') {
    return <ServerUnavailableScreen onRetry={retrySessionCheck} />;
  }
  if (status === 'authenticated') {
    return <Navigate to={readRedirectFrom(location.state)} replace />;
  }
  return <Outlet />;
}
