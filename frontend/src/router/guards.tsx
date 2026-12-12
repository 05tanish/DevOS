import { useEffect, useState, useRef, type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { AppLayout } from '../components/layout/AppLayout';
import { isRunningStandalone } from '../lib/pwa';
import { api } from '../lib/api';

function useAuthSessionCheck() {
  const { isAuthenticated, setAuth, logout } = useAuthStore();
  const [checking, setChecking] = useState(!isAuthenticated);
  const hasChecked = useRef(false);

  useEffect(() => {
    if (isAuthenticated || hasChecked.current) {
      return;
    }
    hasChecked.current = true;

    api.get('/auth/me')
      .then((res) => {
        const user = res.data?.data;
        if (user) setAuth(user);
        setChecking(false);
      })
      .catch(() => {
        logout();
        setChecking(false);
      });
  }, [isAuthenticated, setAuth, logout]);

  return { isAuthenticated, checking };
}

/**
 * On mount, calls /auth/me to validate the httpOnly cookie session with the server.
 * If valid, sets user data in memory. If invalid/expired, redirects to /login.
 * This makes authentication fully server-side — no localStorage token storage.
 */
export function ProtectedRoute() {
  const { isAuthenticated, checking } = useAuthSessionCheck();

  if (checking) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <div className="w-12 h-12 rounded-xl bg-black border border-border overflow-hidden p-1 animate-pulse">
          <img src="/logo.png" alt="DevOS" className="w-full h-full object-contain" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  );
}

/**
 * Smart entry route at `/`:
 * - Authenticated users enter the workspace Dashboard immediately (no friction).
 * - Installed standalone PWAs when signed out go directly to `/login`.
 * - Public browser visitors see the cinematic Landing Page at `/`.
 */
export function RootEntryRoute({
  landing,
  dashboard,
}: {
  landing: ReactNode;
  dashboard: ReactNode;
}) {
  const { isAuthenticated, checking } = useAuthSessionCheck();

  if (checking) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <div className="w-12 h-12 rounded-xl bg-black border border-border overflow-hidden p-1 animate-pulse">
          <img src="/logo.png" alt="DevOS" className="w-full h-full object-contain" />
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <AppLayout>{dashboard}</AppLayout>;
  }

  if (isRunningStandalone()) {
    return <Navigate to="/login" replace />;
  }

  return <>{landing}</>;
}

export function AuthRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (isAuthenticated) return <Navigate to="/" replace />;
  return <Outlet />;
}
