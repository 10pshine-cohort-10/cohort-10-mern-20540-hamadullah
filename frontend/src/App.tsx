import { createRoutesFromElements, Route } from 'react-router';
import { AppLayout } from './components/layout/AppLayout';
import { AuthLayout } from './components/layout/AuthLayout';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { NoteEditorRoute } from './pages/NoteEditorRoute';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { SignupPage } from './pages/SignupPage';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { PublicOnlyRoute } from './routes/PublicOnlyRoute';

/**
 * Every page of the app. They are used with a "data router" (createBrowserRouter in
 * main.tsx, createMemoryRouter in tests), which is what makes useBlocker work, so the
 * editor can warn about unsaved changes before any navigation.
 */
export const appRoutes = createRoutesFromElements(
  <>
    <Route element={<PublicOnlyRoute />}>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
      </Route>
    </Route>

    <Route element={<ProtectedRoute />}>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/notes/new" element={<NoteEditorRoute />} />
        <Route path="/notes/:id" element={<NoteEditorRoute />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>
    </Route>

    <Route path="*" element={<NotFoundPage />} />
  </>,
);
