import { Suspense, lazy, Component, type ReactNode } from 'react';
import { Routes, Route } from 'react-router-dom';
import { ProtectedRoute, AuthRoute, RootEntryRoute } from './guards';

// Auth pages (eager-loaded — small, needed immediately)
import { LoginPage } from '../pages/auth/LoginPage';
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from '../pages/auth/VerifyEmailPage';

// Lazy-loaded public landing & app pages
const LandingPage     = lazy(() => import('../pages/LandingPage'));
const DashboardPage   = lazy(() => import('../pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const DSAPage         = lazy(() => import('../pages/DSAPage').then(m => ({ default: m.DSAPage })));
const NotesPage       = lazy(() => import('../pages/NotesPage').then(m => ({ default: m.NotesPage })));
const PlannerPage     = lazy(() => import('../pages/PlannerPage').then(m => ({ default: m.PlannerPage })));
const JobsPage        = lazy(() => import('../pages/JobsPage').then(m => ({ default: m.JobsPage })));
const EmailEnquiriesPage = lazy(() => import('../pages/EmailEnquiriesPage').then(m => ({ default: m.EmailEnquiriesPage })));

const ResourcesPage   = lazy(() => import('../pages/ResourcesPage').then(m => ({ default: m.ResourcesPage })));
const BooksPage       = lazy(() => import('../pages/BooksPage').then(m => ({ default: m.BooksPage })));
const GitHubPage      = lazy(() => import('../pages/GitHubPage').then(m => ({ default: m.GitHubPage })));
const PriorityPage    = lazy(() => import('../pages/PriorityPage'));
const SettingsPage    = lazy(() => import('../pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
// V2 Pages
const ProjectsPage      = lazy(() => import('../pages/ProjectsPage'));
const HackathonsPage    = lazy(() => import('../pages/HackathonsPage'));
const DsaConceptsPage  = lazy(() => import('../pages/DsaConceptsPage'));
const LogsPage         = lazy(() => import('../pages/LogsPage'));
const ContactsPage     = lazy(() => import('../pages/ContactsPage'));
const CollegePlacementPage = lazy(() => import('../pages/CollegePlacementPage').then(m => ({ default: m.CollegePlacementPage })));
const CaptureHistoryPage = lazy(() => import('../pages/CaptureHistoryPage'));
const LifePage = lazy(() => import('../pages/LifePage'));

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-full min-h-[400px]">
      <div className="flex flex-col items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-black border border-border overflow-hidden p-1 shadow-sm animate-pulse">
          <img src="/logo.png" alt="DevOS" className="w-full h-full object-contain" />
        </div>
        <p className="text-xs font-mono text-muted-foreground">Loading workspace…</p>
      </div>
    </div>
  );
}

/**
 * Catches "Failed to fetch dynamically imported module" errors that happen
 * when Vercel deploys a new build — old chunk hashes 404. Auto-reloads once.
 */
class ChunkErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    const isChunkError =
      error.message?.includes('Failed to fetch dynamically imported module') ||
      error.message?.includes('Importing a module script failed') ||
      error.name === 'ChunkLoadError';
      
    if (isChunkError) {
      return { hasError: true };
    }
    // Don't catch normal rendering errors here, let Vite's overlay handle them in dev
    return { hasError: false };
  }

  componentDidCatch(error: Error) {
    const isChunkError =
      error.message?.includes('Failed to fetch dynamically imported module') ||
      error.message?.includes('Importing a module script failed') ||
      error.name === 'ChunkLoadError';

    if (isChunkError) {
      const reloaded = sessionStorage.getItem('chunk_reload');
      if (!reloaded) {
        sessionStorage.setItem('chunk_reload', '1');
        window.location.reload();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center h-screen bg-background">
          <div className="text-center space-y-4 p-8">
            <p className="text-lg font-semibold text-foreground">New version available</p>
            <p className="text-sm text-muted-foreground">The app was updated. Reloading...</p>
            <button
              onClick={() => window.location.reload()}
              className="text-sm text-primary underline"
            >
              Click here if it doesn't reload automatically
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function AppRouter() {
  return (
    <ChunkErrorBoundary>
    <Routes>
      {/* Public smart entry (`/`) + preview routes */}
      <Route
        path="/"
        element={
          <RootEntryRoute
            landing={<Suspense fallback={<PageLoader />}><LandingPage /></Suspense>}
            dashboard={<Suspense fallback={<PageLoader />}><DashboardPage /></Suspense>}
          />
        }
      />
      <Route path="/welcome" element={<Suspense fallback={<PageLoader />}><LandingPage /></Suspense>} />
      <Route path="/landing" element={<Suspense fallback={<PageLoader />}><LandingPage /></Suspense>} />

      {/* Auth routes — redirect to / if already logged in */}
      <Route element={<AuthRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
      </Route>

      {/* Protected app routes */}
      <Route element={<ProtectedRoute />}>
        <Route path="/dsa" element={
          <Suspense fallback={<PageLoader />}><DSAPage /></Suspense>
        } />
        <Route path="/dsa-concepts" element={
          <Suspense fallback={<PageLoader />}><DsaConceptsPage /></Suspense>
        } />
        <Route path="/notes" element={
          <Suspense fallback={<PageLoader />}><NotesPage /></Suspense>
        } />
        <Route path="/planner" element={
          <Suspense fallback={<PageLoader />}><PlannerPage /></Suspense>
        } />
        <Route path="/jobs" element={
          <Suspense fallback={<PageLoader />}><JobsPage /></Suspense>
        } />
        <Route path="/email-enquiries" element={
          <Suspense fallback={<PageLoader />}><EmailEnquiriesPage /></Suspense>
        } />

        <Route path="/resources" element={
          <Suspense fallback={<PageLoader />}><ResourcesPage /></Suspense>
        } />
        <Route path="/books" element={
          <Suspense fallback={<PageLoader />}><BooksPage /></Suspense>
        } />
        <Route path="/github" element={
          <Suspense fallback={<PageLoader />}><GitHubPage /></Suspense>
        } />
        <Route path="/priority" element={
          <Suspense fallback={<PageLoader />}><PriorityPage /></Suspense>
        } />
        <Route path="/settings" element={
          <Suspense fallback={<PageLoader />}><SettingsPage /></Suspense>
        } />
        {/* V2 Routes */}
        <Route path="/projects" element={
          <Suspense fallback={<PageLoader />}><ProjectsPage /></Suspense>
        } />
        <Route path="/hackathons" element={
          <Suspense fallback={<PageLoader />}><HackathonsPage /></Suspense>
        } />
        <Route path="/logs" element={
          <Suspense fallback={<PageLoader />}><LogsPage /></Suspense>
        } />
        <Route path="/contacts" element={
          <Suspense fallback={<PageLoader />}><ContactsPage /></Suspense>
        } />
        <Route path="/college-placement" element={
          <Suspense fallback={<PageLoader />}><CollegePlacementPage /></Suspense>
        } />
        <Route path="/captures" element={
          <Suspense fallback={<PageLoader />}><CaptureHistoryPage /></Suspense>
        } />
        <Route path="/life" element={
          <Suspense fallback={<PageLoader />}><LifePage /></Suspense>
        } />
      </Route>
    </Routes>
    </ChunkErrorBoundary>
  );
}
