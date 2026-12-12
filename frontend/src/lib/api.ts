import axios from 'axios';
import { useAuthStore } from '../stores/authStore';
import { clearQueryCache, invalidateQueryCache } from './queryCache';

export function getAxiosErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null) {
    const maybe = err as { response?: { data?: { message?: string; error?: string } }; message?: string };
    return maybe.response?.data?.message || maybe.response?.data?.error || maybe.message || fallback;
  }
  return fallback;
}

export const api = axios.create({
  // Use VITE_API_URL if provided, else use relative /api to hit the Vite proxy in local dev (prevents cross-origin cookie drops)
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
  // withCredentials=true sends the httpOnly 'access_token' cookie automatically
  withCredentials: true,
});

// No manual Authorization header — cookie is sent automatically by the browser

const MUTATION_METHODS = new Set(['post', 'patch', 'put', 'delete']);

function invalidateCachesForMutation(url: string | undefined) {
  if (!url) return;
  const cleanUrl = url.replace(/^\/+api\//, '/').replace(/^\/+/, '');
  const prefixes = new Set<string>();

  if (cleanUrl.startsWith('auth/logout')) {
    clearQueryCache();
    return;
  }

  const rootSegment = cleanUrl.split('?')[0].split('/')[0];
  if (rootSegment) {
    prefixes.add(rootSegment);
  }

  // Keep Dashboard & Daily Activity snapshots fresh after any workspace mutation
  if (
    ['planner', 'jobs', 'email-enquiries', 'dsa', 'github', 'priorities', 'notes', 'books', 'reminders'].includes(
      rootSegment,
    )
  ) {
    prefixes.add('dashboard');
    prefixes.add('analytics');
  }

  if (prefixes.size > 0) {
    invalidateQueryCache(Array.from(prefixes));
  }
}

/**
 * Track whether we have already handled a 401 in this browser session.
 * Once set to true, subsequent 401s are silently rejected without
 * calling logout() again (which would re-trigger state updates / re-renders).
 * The flag resets when the user successfully logs back in (see below).
 */
let hasLoggedOut = false;

// Handle 401 — auto logout & automatic SWR cache invalidation on mutations
api.interceptors.response.use(
  (response) => {
    const url = response.config.url;
    if (url?.includes('/auth/login') && response.status === 200) {
      hasLoggedOut = false;
      clearQueryCache();
    } else if (response.config.method && MUTATION_METHODS.has(response.config.method.toLowerCase())) {
      invalidateCachesForMutation(url);
    }
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const isAuthPage = window.location.pathname.startsWith('/login') ||
                       window.location.pathname.startsWith('/forgot-password') ||
                       window.location.pathname.startsWith('/reset-password') ||
                       window.location.pathname.startsWith('/register');

    if (status === 401 && !isAuthPage && !hasLoggedOut) {
      hasLoggedOut = true;
      clearQueryCache();
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  }
);
