import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../App';
import { AuthProvider } from '../context/AuthProvider';
import { ThemeProvider } from '../context/ThemeProvider';
import { installFakeApi } from './fake-api';
import type { FakeRoutes } from './fake-api';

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
  /** Render these routes instead of the real <App /> (for testing guards in isolation). */
  children?: ReactNode;
}

/** Renders the app with every provider, a fake API and a user-event instance. */
export function renderApp({ route = '/', api = {}, children }: RenderOptions = {}) {
  const fakeApi = installFakeApi(api);
  const user = userEvent.setup();
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <ThemeProvider>
        <AuthProvider>
          {children ?? <App />}
          <LocationProbe />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
  return { ...view, api: fakeApi, user };
}
