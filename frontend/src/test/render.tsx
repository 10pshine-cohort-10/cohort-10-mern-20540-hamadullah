import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { createMemoryRouter, Outlet, useLocation } from 'react-router';
import type { RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { appRoutes } from '../App';
import { AuthProvider } from '../context/AuthProvider';
import { ThemeProvider } from '../context/ThemeProvider';
import { ToastProvider } from '../context/ToastProvider';
import { installFakeApi, notesPageReply } from './fake-api';
import type { FakeApi, FakeRoutes } from './fake-api';

/** Prints the current URL so tests can check where the router went. */
function LocationProbe() {
  const location = useLocation();
  // A plain <div>: an <output> element would count as an extra "status" region.
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

interface RenderOptions {
  /** The URL the app starts on. */
  route?: string;
  api?: FakeRoutes;
  /** Render these <Routes> instead of the real app routes (for testing guards in isolation). */
  children?: ReactNode;
  /** Set when the test uses Jest's fake timers, so typing and clicking move the fake clock. */
  fakeTimers?: boolean;
}

export type RenderAppResult = RenderResult & {
  api: FakeApi;
  user: UserEvent;
  router: ReturnType<typeof createMemoryRouter>;
};

/** Renders the app with every provider, a fake API, a memory router and user-event. */
export function renderApp({
  route = '/',
  api = {},
  children,
  fakeTimers = false,
}: RenderOptions = {}): RenderAppResult {
  // The dashboard always asks for notes; tests that do not care get an empty list.
  const fakeApi = installFakeApi({ 'GET /notes': notesPageReply([]), ...api });
  const user = userEvent.setup(fakeTimers ? { advanceTimers: jest.advanceTimersByTime } : {});
  const routes: RouteObject[] = children
    ? [
        {
          path: '*',
          element: (
            <>
              {children}
              <LocationProbe />
            </>
          ),
        },
      ]
    : [
        {
          element: (
            <>
              <Outlet />
              <LocationProbe />
            </>
          ),
          children: appRoutes,
        },
      ];
  const router = createMemoryRouter(routes, { initialEntries: [route] });
  const view = render(
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
  return { ...view, api: fakeApi, user, router };
}
