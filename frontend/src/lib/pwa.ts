import { usePwaStore, type BeforeInstallPromptEvent, type PwaPlatform } from '../stores/pwaStore';

export function detectPlatform(): PwaPlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIos) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

let initialized = false;

export function initPwa(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const store = usePwaStore.getState();
  store.setPlatform(detectPlatform());
  store.setStandalone(isRunningStandalone());
  store.setOnline(navigator.onLine);

  window.addEventListener('online', () => usePwaStore.getState().setOnline(true));
  window.addEventListener('offline', () => usePwaStore.getState().setOnline(false));

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    usePwaStore.getState().setDeferredPrompt(event as BeforeInstallPromptEvent);
  });

  window.addEventListener('appinstalled', () => {
    usePwaStore.getState().setDeferredPrompt(null);
    usePwaStore.getState().setStandalone(true);
  });

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      registerServiceWorker().catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
    });
  }
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;

  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

  if (registration.waiting) {
    usePwaStore.getState().setUpdateAvailable(registration.waiting);
  }

  registration.addEventListener('updatefound', () => {
    const newWorker = registration.installing;
    if (!newWorker) return;

    newWorker.addEventListener('statechange', () => {
      if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
        usePwaStore.getState().setUpdateAvailable(newWorker);
      }
    });
  });

  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });

  return registration;
}

export async function applySwUpdate(): Promise<'applied' | 'pending' | 'cancelled'> {
  const { waitingWorker } = usePwaStore.getState();
  if (!waitingWorker) return 'cancelled';
  const { user } = await import('../stores/authStore').then((module) => ({ user: module.useAuthStore.getState().user }));
  if (user?.id) {
    const { listMutations } = await import('./offlineStore');
    if ((await listMutations(user.id)).length > 0) return 'pending';
  }
  if (!window.confirm('Reload DevOS to install this update? Save any unsaved editor text first.')) return 'cancelled';
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  return 'applied';
}

export async function triggerNativeInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const { deferredPrompt } = usePwaStore.getState();
  if (!deferredPrompt) return 'unavailable';

  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  if (choice.outcome === 'accepted') {
    usePwaStore.getState().setDeferredPrompt(null);
  }
  return choice.outcome;
}

export async function installOrShowInstructions(): Promise<void> {
  const store = usePwaStore.getState();
  if (store.deferredPrompt) {
    const outcome = await triggerNativeInstall();
    if (outcome === 'accepted') return;
  }
  store.openInstallModal();
}
